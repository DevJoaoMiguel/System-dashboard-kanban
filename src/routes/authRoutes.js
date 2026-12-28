const router = require('express').Router();
const auth = require('../controllers/authController');
const { requireAuth } = require('../middlewares/authentication');

router.get('/login', auth.loginPage);
router.post('/login', auth.login);
router.post('/logout', auth.logout);
router.get('/account/password', requireAuth, auth.passwordPage);
router.post('/account/password', requireAuth, auth.changePassword);

module.exports = router;
