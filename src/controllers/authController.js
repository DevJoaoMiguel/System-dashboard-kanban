const prisma = require('../config/database');
const { verifyPassword, hashPassword } = require('../utils/password');
const { createSession, destroySession } = require('../middlewares/authentication');

const attempts = new Map();
const safeNext = value => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/';

exports.loginPage = (req, res) => {
  if (req.user) return res.redirect(req.user.mustChangePassword ? '/account/password?first=1' : '/');
  res.render('auth/login', { title: 'Entrar', error: null, next: safeNext(req.query.next) });
};

exports.login = async (req, res, next) => {
  try {
    if (!prisma.user || !prisma.session) {
      return res.status(503).render('auth/login', { title: 'Preparação necessária', error: 'O banco ainda está usando um Prisma Client antigo. Feche o servidor, execute npm run db:setup e inicie novamente.', next: safeNext(req.body.next) });
    }
    const ip = req.ip || 'local';
    const now = Date.now();
    const state = attempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
    if (state.resetAt <= now) { state.count = 0; state.resetAt = now + 15 * 60 * 1000; }
    if (state.count >= 8) return res.status(429).render('auth/login', { title: 'Entrar', error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', next: safeNext(req.body.next) });
    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = await prisma.user.findUnique({ where: { username } });
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!valid) {
      state.count++;
      attempts.set(ip, state);
      return res.status(401).render('auth/login', { title: 'Entrar', error: 'Usuário ou senha incorretos.', next: safeNext(req.body.next) });
    }
    attempts.delete(ip);
    await createSession(res, user.id);
    res.redirect(user.mustChangePassword ? '/account/password?first=1' : safeNext(req.body.next));
  } catch (error) {
    if (error.code === 'P2021' || error.code === 'P2022') {
      return res.status(503).render('auth/login', { title: 'Preparação necessária', error: 'As tabelas de login ainda não foram criadas. Feche o servidor e execute npm run db:setup.', next: safeNext(req.body.next) });
    }
    next(error);
  }
};

exports.logout = async (req, res, next) => {
  try { await destroySession(req, res); res.redirect('/login'); }
  catch (error) { next(error); }
};

exports.passwordPage = (req, res) => res.render('auth/password', { title: 'Alterar senha', error: null, firstLogin: req.user.mustChangePassword });

exports.changePassword = async (req, res, next) => {
  try {
    const current = String(req.body.currentPassword || '');
    const password = String(req.body.password || '');
    const confirmation = String(req.body.confirmation || '');
    const showError = message => res.status(400).render('auth/password', { title: 'Alterar senha', error: message, firstLogin: req.user.mustChangePassword });
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!await verifyPassword(current, user.passwordHash)) return showError('A senha atual não confere.');
    if (password.length < 8) return showError('A nova senha precisa ter pelo menos 8 caracteres.');
    if (password === current) return showError('Escolha uma senha diferente da atual.');
    if (password !== confirmation) return showError('A confirmação não corresponde à nova senha.');
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: false } });
    res.redirect('/?passwordChanged=1');
  } catch (error) { next(error); }
};
