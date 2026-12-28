require('dotenv').config();
const express = require('express');
const path = require('path');
const methodOverride = require('method-override');
const routes = require('./src/routes');
const authRoutes = require('./src/routes/authRoutes');
const { ensureSettings, defaultSettings } = require('./src/services/boardService');
const { loadUser, requireAuth } = require('./src/middlewares/authentication');
const prisma = require('./src/config/database');
const errorHandler = require('./src/middlewares/errorHandler');
const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res, next) => { res.locals.currentPath = req.path; res.locals.settings = defaultSettings; next(); });
app.use(loadUser);
app.use((req, res, next) => { res.locals.currentUser = req.user || null; res.locals.todayReminders = []; next(); });
app.use('/', authRoutes);
app.use(requireAuth);
app.use(async (req, res, next) => {
  try {
    res.locals.settings = await ensureSettings(req.user);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    const items = await prisma.plannerItem.findMany({ where: { userId: req.user.id, OR: [{ scheduledFor: { gte: today, lt: tomorrow } }, { isRoutine: true, recurrenceDay: today.getDay() }] }, include: { occurrences: { where: { date: today } } }, orderBy: { scheduledFor: 'asc' } });
    res.locals.todayReminders = items.filter(item => {
      if (item.isRoutine) return !item.occurrences.some(occurrence => occurrence.completedAt);
      return !item.completedAt;
    });
    next();
  } catch (error) {
    res.locals.settings = defaultSettings;
    next(error);
  }
});
app.use('/', routes);
app.use((req, res) => res.status(404).render('404', { title: 'Página não encontrada', active: '' }));
app.use(errorHandler);
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`IdeaFlow disponível em http://localhost:${port}`);
});
