const prisma = require('../config/database');
const { ensureBoard } = require('../services/boardService');

exports.index = async (req, res, next) => {
  try {
    const board = await ensureBoard(req.user.id);
    const ideas = await prisma.idea.findMany({ where: { column: { boardId: board.id } }, include: { column: true, tasks: true }, orderBy: { createdAt: 'desc' } });
    const total = ideas.length;
    const completed = ideas.filter(i => i.completedAt).length;
    const inProgress = ideas.filter(i => !i.completedAt && i.column.position > 0).length;
    const overdue = ideas.filter(i => !i.completedAt && i.dueDate && i.dueDate < new Date()).length;
    const categories = {};
    ideas.forEach(i => categories[i.category] = (categories[i.category] || 0) + 1);
    const months = [], created = [], finished = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - offset);
      months.push(d.toLocaleDateString('pt-BR', { month: 'short' }));
      created.push(ideas.filter(i => i.createdAt.getMonth() === d.getMonth() && i.createdAt.getFullYear() === d.getFullYear()).length);
      finished.push(ideas.filter(i => i.completedAt && i.completedAt.getMonth() === d.getMonth() && i.completedAt.getFullYear() === d.getFullYear()).length);
    }
    res.render('dashboard', { title: 'Dashboard', active: 'dashboard', stats: { total, completed, inProgress, overdue, rate: total ? Math.round(completed / total * 100) : 0 }, ideas: ideas.slice(0, 6), chart: { months, created, finished, categories: Object.keys(categories), categoryValues: Object.values(categories) } });
  } catch (error) { next(error); }
};
