const prisma = require('../config/database');
const { ensureBoard } = require('../services/boardService');
exports.index = async (req, res, next) => {
  try {
    const base = await ensureBoard(req.user.id);
    const board = await prisma.board.findUnique({ where: { id: base.id }, include: { columns: { orderBy: { position: 'asc' }, include: { ideas: { orderBy: { position: 'asc' }, include: { tasks: true } } } } } });
    res.render('board', { title: 'Meu Kanban', active: 'board', board, priorities: { LOW: 'Baixa', MEDIUM: 'Média', HIGH: 'Alta', URGENT: 'Urgente' } });
  } catch (error) { next(error); }
};
exports.createColumn = async (req, res, next) => {
  try {
    const board = await ensureBoard(req.user.id);
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Informe o nome da etapa.' });
    if (name.length > 40) return res.status(400).json({ error: 'O nome da etapa deve ter até 40 caracteres.' });
    const color = String(req.body.color || '#64748b');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: 'Escolha uma cor válida.' });
    const position = await prisma.column.count({ where: { boardId: board.id } });
    const column = await prisma.column.create({ data: { name, color, position, isDone: Boolean(req.body.isDone), boardId: board.id } });
    res.json(column);
  } catch (error) { next(error); }
};
exports.reorderColumns = async (req, res, next) => {
  try {
    const board = await ensureBoard(req.user.id);
    const ids = Array.isArray(req.body.order) ? req.body.order.map(Number) : [];
    const columns = await prisma.column.findMany({ where: { boardId: board.id }, select: { id: true } });
    const currentIds = columns.map(column => column.id);
    if (ids.length !== currentIds.length || ids.some(id => !Number.isInteger(id)) || new Set(ids).size !== ids.length || ids.some(id => !currentIds.includes(id))) {
      return res.status(400).json({ error: 'A ordem enviada não corresponde às etapas deste quadro.' });
    }
    await prisma.$transaction(ids.map((id, position) => prisma.column.update({ where: { id }, data: { position } })));
    res.json({ success: true });
  } catch (error) { next(error); }
};
exports.updateColumn = async (req, res, next) => {
  try {
    const board = await ensureBoard(req.user.id);
    const id = Number(req.params.id);
    const column = await prisma.column.findFirst({ where: { id, boardId: board.id } });
    if (!column) return res.status(404).json({ error: 'Etapa não encontrada.' });
    const name = String(req.body.name || '').trim();
    const color = String(req.body.color || '');
    if (!name || name.length > 40) return res.status(400).json({ error: 'Informe um nome de até 40 caracteres.' });
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: 'Escolha uma cor válida.' });
    const isDone = Boolean(req.body.isDone);
    await prisma.$transaction(async tx => {
      await tx.column.update({ where: { id }, data: { name, color, isDone } });
      if (isDone !== column.isDone) {
        await tx.idea.updateMany({ where: { columnId: id }, data: { completedAt: isDone ? new Date() : null } });
      }
    });
    res.json({ success: true });
  } catch (error) { next(error); }
};
exports.deleteColumn = async (req, res, next) => {
  try {
    const board = await ensureBoard(req.user.id);
    const id = Number(req.params.id);
    const column = await prisma.column.findFirst({ where: { id, boardId: board.id }, include: { ideas: true } });
    if (!column) return res.status(404).json({ error: 'Etapa não encontrada.' });
    if (await prisma.column.count({ where: { boardId: board.id } }) <= 1) return res.status(400).json({ error: 'O quadro precisa manter pelo menos uma etapa.' });
    const destinationId = Number(req.body.destinationId);
    if (column.ideas.length && (!destinationId || destinationId === id)) return res.status(400).json({ error: 'Escolha uma etapa de destino para as ideias desta etapa.' });
    const destination = column.ideas.length ? await prisma.column.findFirst({ where: { id: destinationId, boardId: board.id } }) : null;
    if (column.ideas.length && !destination) return res.status(400).json({ error: 'A etapa de destino não é válida.' });
    await prisma.$transaction(async tx => {
      if (destination) {
        await tx.idea.updateMany({ where: { columnId: id }, data: { columnId: destination.id, completedAt: destination.isDone ? new Date() : null } });
        const moved = await tx.idea.findMany({ where: { columnId: destination.id }, orderBy: { position: 'asc' }, select: { id: true } });
        for (let index = 0; index < moved.length; index++) await tx.idea.update({ where: { id: moved[index].id }, data: { position: index } });
      }
      await tx.column.delete({ where: { id } });
      const remaining = await tx.column.findMany({ where: { boardId: board.id }, orderBy: { position: 'asc' }, select: { id: true } });
      for (let index = 0; index < remaining.length; index++) await tx.column.update({ where: { id: remaining[index].id }, data: { position: index } });
    });
    res.json({ success: true });
  } catch (error) { next(error); }
};
exports.move = async (req, res, next) => {
  try {
    const ideaId = Number(req.body.ideaId), columnId = Number(req.body.columnId);
    const board = await ensureBoard(req.user.id);
    const target = await prisma.column.findFirst({ where: { id: columnId, boardId: board.id } });
    const idea = await prisma.idea.findUnique({ where: { id: ideaId }, include: { column: true } });
    if (!target || !idea || target.boardId !== idea.column.boardId || idea.column.boardId !== board.id) return res.status(404).json({ error: 'Card ou etapa não encontrado.' });
    await prisma.$transaction(async tx => {
      await tx.idea.update({ where: { id: ideaId }, data: { columnId, completedAt: target.isDone ? (idea.completedAt || new Date()) : null } });
      const ids = Array.isArray(req.body.order) ? req.body.order.map(Number) : [ideaId];
      for (let index = 0; index < ids.length; index++) await tx.idea.updateMany({ where: { id: ids[index], columnId }, data: { position: index } });
      if (idea.columnId !== columnId) {
        const remaining = await tx.idea.findMany({ where: { columnId: idea.columnId }, orderBy: { position: 'asc' }, select: { id: true } });
        for (let index = 0; index < remaining.length; index++) await tx.idea.update({ where: { id: remaining[index].id }, data: { position: index } });
      }
      await tx.activity.create({ data: { ideaId, action: `Movida de ${idea.column.name} para ${target.name}` } });
    });
    res.json({ success: true });
  } catch (error) { next(error); }
};
