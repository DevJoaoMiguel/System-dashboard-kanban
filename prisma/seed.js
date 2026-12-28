require('dotenv').config();
const prisma = require('../src/config/database');
const { ensureBoard, ensureSettings } = require('../src/services/boardService');
const { hashPassword } = require('../src/utils/password');

async function seedAccount({ username, displayName, initialPassword }) {
  const user = await prisma.user.upsert({
    where: { username },
    create: { username, displayName, passwordHash: await hashPassword(initialPassword), mustChangePassword: true },
    update: { displayName }
  });
  await ensureBoard(user.id);
  await ensureSettings(user);
  return user;
}

(async () => {
  try {
    await seedAccount({ username: 'ana', displayName: 'Ana Julia', initialPassword: 'ana123' });
    await seedAccount({ username: 'joao', displayName: 'Joao Miguel', initialPassword: 'joao123' });
    console.log('Contas locais e quadros pessoais preparados. As senhas iniciais precisam ser alteradas no primeiro acesso.');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
})();
