const prisma = require('../config/database');
const defaultSettings = { id: 1, profileName: 'Meu espaço', workspaceName: 'Meu espaço de ideias', theme: 'light', accentColor: '#7164e8' };

async function ensureBoard(userId) {
  if (!userId) throw new Error('É necessário informar o usuário para carregar o quadro.');
  let board = await prisma.board.findUnique({ where: { userId }, include: { columns: true } });
  if (!board) {
    const legacyBoard = await prisma.board.findFirst({ where: { userId: null }, include: { columns: true } });
    if (legacyBoard) board = await prisma.board.update({ where: { id: legacyBoard.id }, data: { userId } });
  }
  if (!board) {
    board = await prisma.board.create({
      data: { name: 'Meu espaço de ideias', userId, columns: { create: [
        { name: 'Caixa de entrada', color: '#64748b', position: 0 },
        { name: 'Planejamento', color: '#6366f1', position: 1 },
        { name: 'Em andamento', color: '#f59e0b', position: 2 },
        { name: 'Em revisão', color: '#0ea5e9', position: 3 },
        { name: 'Concluído', color: '#16a34a', position: 4, isDone: true }
      ] } }
    });
  }
  return prisma.board.findUnique({ where: { id: board.id }, include: { columns: { orderBy: { position: 'asc' } } } });
}
async function ensureSettings(user) {
  if (!user?.id) throw new Error('É necessário informar o usuário para carregar as preferências.');
  try {
    let settings = await prisma.setting.findUnique({ where: { userId: user.id } });
    if (settings) return settings;
    const legacy = await prisma.setting.findFirst({ where: { userId: null } });
    if (legacy) return prisma.setting.update({ where: { id: legacy.id }, data: { userId: user.id, profileName: user.displayName } });
    return prisma.setting.create({ data: { userId: user.id, profileName: user.displayName, workspaceName: `Espaço de ${user.displayName}` } });
  } catch (error) { throw error; }
}
module.exports = { ensureBoard, ensureSettings, defaultSettings };
