module.exports = (error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.locals.settings ||= { profileName: 'Meu espaço', workspaceName: 'Meu espaço de ideias', theme: 'light', accentColor: '#7164e8' };
  res.status(500).render('error', { title: 'Erro', active: '', message: process.env.NODE_ENV === 'development' ? error.message : 'Ocorreu um erro inesperado.' });
};
