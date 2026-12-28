const crypto = require('crypto');
const prisma = require('../config/database');

if (!process.env.SESSION_SECRET && process.env.DATABASE_URL) console.warn('SESSION_SECRET não configurado: usando uma chave derivada do DATABASE_URL. Configure uma chave aleatória exclusiva no .env.');
const secret = process.env.SESSION_SECRET || (process.env.DATABASE_URL ? crypto.createHash('sha256').update(`ideaflow-session:${process.env.DATABASE_URL}`).digest('hex') : crypto.randomBytes(48).toString('hex'));
const cookieName = 'ideaflow.sid';
const sessionLifetime = 30 * 24 * 60 * 60 * 1000;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const signature = value => crypto.createHmac('sha256', secret).update(value).digest('base64url');

function setSessionCookie(res, token) {
  const value = `${token}.${signature(token)}`;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(sessionLifetime / 1000)}${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

function readToken(req) {
  const header = req.headers.cookie || '';
  const cookie = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`));
  if (!cookie) return null;
  const value = decodeURIComponent(cookie.slice(cookieName.length + 1));
  const separator = value.lastIndexOf('.');
  if (separator < 1) return null;
  const token = value.slice(0, separator), supplied = Buffer.from(value.slice(separator + 1));
  const expected = Buffer.from(signature(token));
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected) ? token : null;
}

async function loadUser(req, res, next) {
  try {
    const token = readToken(req);
    if (!token) return next();
    if (!prisma.session || !prisma.user) return next(new Error('Prisma Client antigo: feche o servidor e execute npm run db:setup.'));
    const sid = digest(token);
    const session = await prisma.session.findUnique({ where: { sid } });
    if (!session || session.expiresAt <= new Date()) {
      if (session) await prisma.session.deleteMany({ where: { sid } });
      clearSessionCookie(res);
      return next();
    }
    const data = JSON.parse(session.data);
    const user = await prisma.user.findUnique({ where: { id: Number(data.userId) }, select: { id: true, username: true, displayName: true, mustChangePassword: true } });
    if (!user) {
      await prisma.session.deleteMany({ where: { sid } });
      clearSessionCookie(res);
      return next();
    }
    req.user = user;
    req.authSessionId = sid;
    req.authSessionExpiresAt = session.expiresAt;
    next();
  } catch (error) { next(error); }
}

function requireAuth(req, res, next) {
  if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl || '/')}`);
  if (req.user.mustChangePassword && !req.path.startsWith('/account/password')) return res.redirect('/account/password?first=1');
  next();
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const sid = digest(token);
  const expiresAt = new Date(Date.now() + sessionLifetime);
  return prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } })
    .then(() => prisma.session.create({ data: { sid, data: JSON.stringify({ userId }), expiresAt } }))
    .then(() => setSessionCookie(res, token));
}

async function destroySession(req, res) {
  if (req.authSessionId) await prisma.session.deleteMany({ where: { sid: req.authSessionId } });
  clearSessionCookie(res);
}

module.exports = { loadUser, requireAuth, createSession, destroySession };
