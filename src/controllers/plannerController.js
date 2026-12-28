const prisma = require('../config/database');

const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const safeDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) || dateKey(date) !== value ? null : date;
};

function weekStart(date) {
  const monday = startOfDay(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

exports.index = async (req, res, next) => {
  try {
    const requested = safeDate(String(req.query.week || '')) || new Date();
    const monday = weekStart(requested);
    const sunday = new Date(monday); sunday.setDate(sunday.getDate() + 7);
    const items = await prisma.plannerItem.findMany({
      where: { userId: req.user.id, OR: [{ scheduledFor: { gte: monday, lt: sunday } }, { isRoutine: true }] },
      include: { occurrences: { where: { date: { gte: monday, lt: sunday } } } },
      orderBy: [{ scheduledFor: 'asc' }, { createdAt: 'asc' }]
    });
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday); date.setDate(monday.getDate() + index);
      const key = dateKey(date);
      const dayItems = items.filter(item => item.isRoutine ? item.recurrenceDay === date.getDay() : dateKey(item.scheduledFor) === key).map(item => ({
        ...item,
        displayDate: item.isRoutine ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), item.scheduledFor.getHours(), item.scheduledFor.getMinutes()) : item.scheduledFor,
        completed: item.isRoutine ? Boolean(item.occurrences.find(occurrence => dateKey(occurrence.date) === key)?.completedAt) : Boolean(item.completedAt)
      }));
      return { date, key, label: date.toLocaleDateString('pt-BR', { weekday: 'long' }), shortLabel: date.toLocaleDateString('pt-BR', { weekday: 'short' }), today: key === dateKey(new Date()), items: dayItems };
    });
    res.render('planner', { title: 'Agenda da semana', active: 'planner', days, monday, previousWeek: dateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7)), nextWeek: dateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7)), currentWeek: dateKey(weekStart(new Date())) });
  } catch (error) { next(error); }
};

exports.routines = async (req, res, next) => {
  try {
    const items = await prisma.plannerItem.findMany({ where: { userId: req.user.id, isRoutine: true }, orderBy: [{ recurrenceDay: 'asc' }, { scheduledFor: 'asc' }, { title: 'asc' }] });
    const weekdays = Array.from({ length: 7 }, (_, index) => {
      const dayNumber = (index + 1) % 7;
      return { dayNumber, label: new Date(2024, 0, 7 + dayNumber).toLocaleDateString('pt-BR', { weekday: 'long' }), items: items.filter(item => item.recurrenceDay === dayNumber) };
    });
    res.render('routines', { title: 'Minhas rotinas', active: 'routines', weekdays, routineCount: items.length, created: req.query.created === '1', deleted: req.query.deleted === '1' });
  } catch (error) { next(error); }
};

exports.createRoutine = async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    const timeText = String(req.body.time || '09:00');
    const selectedDays = Array.isArray(req.body.days) ? req.body.days : req.body.days ? [req.body.days] : [];
    const days = [...new Set(selectedDays.map(Number))];
    if (!title || title.length > 120) return res.status(400).send('Informe um nome de rotina com até 120 caracteres.');
    if (!days.length || days.some(day => !Number.isInteger(day) || day < 0 || day > 6)) return res.status(400).send('Selecione pelo menos um dia da semana.');
    if (!/^\d{2}:\d{2}$/.test(timeText)) return res.status(400).send('Informe um horário válido.');
    const [hours, minutes] = timeText.split(':').map(Number);
    if (hours > 23 || minutes > 59) return res.status(400).send('Informe um horário válido.');
    const reminder = req.body.reminderMinutes === '' ? null : Number(req.body.reminderMinutes);
    if (reminder !== null && ![0, 5, 15, 30, 60, 1440].includes(reminder)) return res.status(400).send('Escolha um lembrete válido.');
    const details = String(req.body.details || '').trim() || null;
    const now = new Date();
    await prisma.plannerItem.createMany({ data: days.map(recurrenceDay => {
      const scheduledFor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
      const difference = (recurrenceDay - scheduledFor.getDay() + 7) % 7;
      scheduledFor.setDate(scheduledFor.getDate() + difference);
      return { userId: req.user.id, title, details, type: 'ROUTINE', scheduledFor, recurrenceDay, isRoutine: true, reminderMinutesBefore: reminder, reminderAt: reminder === null ? null : new Date(scheduledFor.getTime() - reminder * 60000) };
    }) });
    res.redirect('/routines?created=1');
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    const type = String(req.body.type || 'TASK');
    const dateText = String(req.body.date || '');
    const timeText = String(req.body.time || '09:00');
    if (!title || title.length > 120) return res.status(400).send('Informe um título de até 120 caracteres.');
    if (!['TASK', 'APPOINTMENT', 'ROUTINE', 'NOTE'].includes(type)) return res.status(400).send('Tipo de compromisso inválido.');
    if (!/^\d{2}:\d{2}$/.test(timeText)) return res.status(400).send('Informe um horário válido.');
    const date = safeDate(dateText);
    if (!date) return res.status(400).send('Escolha uma data válida.');
    const [hours, minutes] = timeText.split(':').map(Number);
    if (hours > 23 || minutes > 59) return res.status(400).send('Informe um horário válido.');
    date.setHours(hours, minutes, 0, 0);
    const repeatWeekly = type === 'ROUTINE' && req.body.repeatWeekly === 'on';
    const reminder = req.body.reminderMinutes === '' ? null : Number(req.body.reminderMinutes);
    if (reminder !== null && ![0, 5, 15, 30, 60, 1440].includes(reminder)) return res.status(400).send('Escolha um intervalo de lembrete válido.');
    await prisma.plannerItem.create({ data: { userId: req.user.id, title, details: String(req.body.details || '').trim() || null, type, scheduledFor: date, isRoutine: repeatWeekly, recurrenceDay: repeatWeekly ? date.getDay() : null, reminderMinutesBefore: reminder, reminderAt: reminder === null ? null : new Date(date.getTime() - reminder * 60000) } });
    res.redirect(`/planner?week=${dateKey(date)}`);
  } catch (error) { next(error); }
};

exports.toggle = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await prisma.plannerItem.findFirst({ where: { id, userId: req.user.id } });
    if (!item) return res.status(404).json({ error: 'Compromisso não encontrado.' });
    const done = req.body.completed === true || req.body.completed === 'true' || req.body.completed === 'on';
    if (item.isRoutine) {
      const date = safeDate(String(req.body.date || ''));
      if (!date || date.getDay() !== item.recurrenceDay) return res.status(400).json({ error: 'Dia da ocorrência inválido.' });
      const occurrenceDate = startOfDay(date);
      await prisma.plannerOccurrence.upsert({
        where: { plannerItemId_date: { plannerItemId: item.id, date: occurrenceDate } },
        create: { plannerItemId: item.id, date: occurrenceDate, completedAt: done ? new Date() : null },
        update: { completedAt: done ? new Date() : null }
      });
      return res.json({ success: true });
    }
    await prisma.plannerItem.update({ where: { id }, data: { completedAt: done ? new Date() : null } });
    res.json({ success: true });
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = await prisma.plannerItem.findFirst({ where: { id, userId: req.user.id }, select: { id: true } });
    if (!item) return res.status(404).send('Compromisso não encontrado.');
    await prisma.plannerItem.delete({ where: { id } });
    res.redirect(String(req.get('referer') || '').includes('/routines') ? '/routines?deleted=1' : '/planner');
  } catch (error) { next(error); }
};
