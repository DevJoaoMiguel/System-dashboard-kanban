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
    const anaPassword = process.env.SEED_ANA_PASSWORD;
    const joaoPassword = process.env.SEED_JOAO_PASSWORD;
    if (!anaPassword || !joaoPassword) throw new Error('Defina SEED_ANA_PASSWORD e SEED_JOAO_PASSWORD no .env antes de executar o seed.');
    await seedAccount({ username: 'ana', displayName: 'Ana Julia', initialPassword: anaPassword });
    await seedAccount({ username: 'joao', displayName: 'Joao Miguel', initialPassword: joaoPassword });
    console.log('Contas locais e quadros pessoais preparados. As senhas iniciais precisam ser alteradas no primeiro acesso.');
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
})();
