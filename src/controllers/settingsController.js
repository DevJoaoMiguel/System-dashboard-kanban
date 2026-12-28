const prisma = require('../config/database');
const { ensureBoard, ensureSettings } = require('../services/boardService');

exports.index = async (req, res, next) => {
  try {
    const settings = await ensureSettings(req.user);
    res.render('settings', { title: 'Configurações', active: 'settings', settings, saved: req.query.saved === '1' });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    if (!prisma.setting || typeof prisma.setting.upsert !== 'function') {
      return res.status(503).send('Prisma Client desatualizado. Pare o servidor e execute npm run db:setup.');
    }
    const profileName = String(req.body.profileName || '').trim();
    const workspaceName = String(req.body.workspaceName || '').trim();
    const theme = String(req.body.theme || 'light');
    const accentColor = String(req.body.accentColor || '');
    if (!profileName || profileName.length > 40) return res.status(400).send('Informe um nome de perfil com até 40 caracteres.');
    if (!workspaceName || workspaceName.length > 80) return res.status(400).send('Informe um nome de espaço com até 80 caracteres.');
    if (!['light', 'dark'].includes(theme)) return res.status(400).send('Tema inválido.');
    if (!/^#[0-9a-fA-F]{6}$/.test(accentColor)) return res.status(400).send('Escolha uma cor de destaque válida.');
    const board = await ensureBoard(req.user.id);
    await prisma.$transaction([
      prisma.setting.upsert({ where: { userId: req.user.id }, create: { userId: req.user.id, profileName, workspaceName, theme, accentColor }, update: { profileName, workspaceName, theme, accentColor } }),
      prisma.board.update({ where: { id: board.id }, data: { name: workspaceName } })
    ]);
    res.redirect('/settings?saved=1');
  } catch (error) {
    if (error.code === 'P2021' || error.code === 'P2022') return res.status(503).send('A tabela de configurações ainda não existe. Pare o servidor e execute npm run db:setup.');
    next(error);
  }
};
