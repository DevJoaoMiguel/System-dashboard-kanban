const prisma = require('../config/database');
const { ensureBoard } = require('../services/boardService');
const priorities = { LOW: 'Baixa', MEDIUM: 'Média', HIGH: 'Alta', URGENT: 'Urgente' };
const ownedIdea = userId => ({ column: { board: { userId } } });

exports.index = async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const where = { AND: [ownedIdea(req.user.id), q ? { OR: [{ title: { contains: q } }, { description: { contains: q } }, { category: { contains: q } }] } : {}] };
    const ideas = await prisma.idea.findMany({ where, include: { column: true }, orderBy: { updatedAt: 'desc' } });
    res.render('ideas/index', { title: 'Minhas ideias', active: 'ideas', ideas, q, priorities });
  } catch (error) { next(error); }
};

exports.new = async (req, res, next) => {
  try { const board = await ensureBoard(req.user.id); res.render('ideas/form', { title: 'Nova ideia', active: 'ideas', idea: null, columns: board.columns, priorities }); }
  catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    if (!title) return res.status(400).send('O título é obrigatório.');
    const board = await ensureBoard(req.user.id);
    const column = await prisma.column.findFirst({ where: { id: Number(req.body.columnId), boardId: board.id } });
    if (!column) return res.status(400).send('Etapa inválida.');
    const idea = await prisma.idea.create({ data: { title, description: req.body.description || null, objective: req.body.objective || null, category: req.body.category || 'Pessoal', priority: req.body.priority || 'MEDIUM', dueDate: req.body.dueDate ? new Date(`${req.body.dueDate}T12:00:00`) : null, columnId: column.id, completedAt: column.isDone ? new Date() : null, activities: { create: { action: 'Ideia criada' } } } });
    res.redirect(`/ideas/${idea.id}`);
  } catch (error) { next(error); }
};

exports.show = async (req, res, next) => {
  try {
    const idea = await prisma.idea.findFirst({ where: { id: Number(req.params.id), ...ownedIdea(req.user.id) }, include: { column: true, tasks: { orderBy: { createdAt: 'asc' } }, comments: { orderBy: { createdAt: 'desc' } }, activities: { orderBy: { createdAt: 'desc' } } } });
    if (!idea) return res.status(404).render('404', { title: 'Não encontrado', active: '' });
    const board = await ensureBoard(req.user.id);
    res.render('ideas/show', { title: idea.title, active: 'ideas', idea, columns: board.columns, priorities, progress: idea.tasks.length ? Math.round(idea.tasks.filter(t => t.completed).length / idea.tasks.length * 100) : 0 });
  } catch (error) { next(error); }
};

exports.edit = async (req, res, next) => {
  try {
    const idea = await prisma.idea.findFirst({ where: { id: Number(req.params.id), ...ownedIdea(req.user.id) } });
    if (!idea) return res.status(404).render('404', { title: 'Não encontrado', active: '' });
    const board = await ensureBoard(req.user.id);
    res.render('ideas/form', { title: 'Editar ideia', active: 'ideas', idea, columns: board.columns, priorities });
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    const id = Number(req.params.id), board = await ensureBoard(req.user.id);
    const existing = await prisma.idea.findFirst({ where: { id, ...ownedIdea(req.user.id) } });
    if (!existing) return res.status(404).render('404', { title: 'Não encontrado', active: '' });
    const column = await prisma.column.findFirst({ where: { id: Number(req.body.columnId), boardId: board.id } });
    if (!column) return res.status(400).send('Etapa inválida.');
    await prisma.idea.update({ where: { id }, data: { title: String(req.body.title || '').trim(), description: req.body.description || null, objective: req.body.objective || null, category: req.body.category || 'Pessoal', priority: req.body.priority || 'MEDIUM', dueDate: req.body.dueDate ? new Date(`${req.body.dueDate}T12:00:00`) : null, columnId: column.id, completedAt: column.isDone ? (existing.completedAt || new Date()) : null, activities: { create: { action: 'Ideia atualizada' } } } });
    res.redirect(`/ideas/${id}`);
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const idea = await prisma.idea.findFirst({ where: { id, ...ownedIdea(req.user.id) }, select: { id: true } });
    if (!idea) return res.status(404).render('404', { title: 'Não encontrado', active: '' });
    await prisma.idea.delete({ where: { id } });
    res.redirect('/ideas');
  } catch (error) { next(error); }
};

exports.addTask = async (req, res, next) => {
  try {
    const id = Number(req.params.id), title = String(req.body.title || '').trim();
    const idea = await prisma.idea.findFirst({ where: { id, ...ownedIdea(req.user.id) }, select: { id: true } });
    if (!idea) return res.status(404).json({ error: 'Ideia não encontrada.' });
    if (!title) return res.status(400).json({ error: 'Informe a tarefa.' });
    const task = await prisma.task.create({ data: { title, ideaId: id } });
    res.json(task);
  } catch (error) { next(error); }
};

exports.toggleTask = async (req, res, next) => {
  try {
    const id = Number(req.params.taskId);
    const task = await prisma.task.findFirst({ where: { id, idea: ownedIdea(req.user.id) } });
    if (!task) return res.status(404).json({ error: 'Tarefa não encontrada.' });
    const updated = await prisma.task.update({ where: { id }, data: { completed: Boolean(req.body.completed) } });
    res.json(updated);
  } catch (error) { next(error); }
};

exports.addComment = async (req, res, next) => {
  try {
    const id = Number(req.params.id), content = String(req.body.content || '').trim();
    const idea = await prisma.idea.findFirst({ where: { id, ...ownedIdea(req.user.id) }, select: { id: true } });
    if (!idea) return res.status(404).json({ error: 'Ideia não encontrada.' });
    if (!content) return res.status(400).json({ error: 'Escreva uma anotação.' });
    const comment = await prisma.comment.create({ data: { content, ideaId: id } });
    res.json(comment);
  } catch (error) { next(error); }
};
