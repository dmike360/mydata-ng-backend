// File Path: mydata-ng-backend/src/routes/authRoutes.js
// Location: src/routes folder

const express = require('express');
const router = express.Router();

const {
  register,
  login,
  verifyOTP,
  passwordlessLogin,
  forgotPassword,
  resetPassword,
  logout,
  refreshToken
} = require('../controllers/authController');

const { protect } = require('../middleware/authMiddleware');
const { validateRegistration, validateLogin } = require('../middleware/validateMiddleware');

// Public routes
router.post('/register', validateRegistration, register);
router.post('/login', validateLogin, login);
router.post('/verify-otp', verifyOTP);
router.post('/passwordless', passwordlessLogin);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/refresh', refreshToken);

// Protected routes
router.post('/logout', protect, logout);

// Social auth routes (to be implemented with passport strategies)
router.get('/google', (req, res) => {
  res.json({ message: 'Google OAuth - To be implemented' });
});

router.get('/microsoft', (req, res) => {
  res.json({ message: 'Microsoft OAuth - To be implemented' });
});

module.exports = router;
