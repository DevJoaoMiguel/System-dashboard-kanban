const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);
const COST = 16384;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: COST, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `$scrypt$${COST}$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

async function verifyPassword(password, encoded) {
  try {
    const [, scheme, n, r, p, saltText, hashText] = encoded.split('$');
    if (scheme !== 'scrypt' || Number(r) !== 8 || Number(p) !== 1) return false;
    const expected = Buffer.from(hashText, 'base64url');
    const derived = await scrypt(password, Buffer.from(saltText, 'base64url'), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch { return false; }
}

module.exports = { hashPassword, verifyPassword };
