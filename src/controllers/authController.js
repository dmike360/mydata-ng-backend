// File Path: mydata-ng-backend/src/controllers/authController.js
// Location: src/controllers folder

const User = require('../models/User');
const Organization = require('../models/Organization');
const OTP = require('../models/OTP');
const tokenService = require('../services/tokenService');
const otpService = require('../services/otpService');
const emailService = require('../services/emailService');
const smsService = require('../services/smsService');
const logger = require('../utils/logger');

// @desc    Register new user
// @route   POST /api/v1/auth/register
// @access  Public

exports.register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, phone, password, role } = req.body;

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // Create user based on role
    let user;
    if (role === 'organization') {
      user = await Organization.create({
        organizationName: req.body.organizationName,
        email,
        phone,
        password
      });
    } else {
      user = await User.create({
        firstName,
        lastName,
        email,
        phone,
        password,
        role: role || 'user'
      });
    }

    // Generate OTP for email verification
    const otp = await otpService.generateOTP(user._id, email, 'email');
    
    // TEMPORARY: Log OTP instead of sending email
    console.log('═══════════════════════════════════════');
    console.log('📧 EMAIL DISABLED FOR TESTING');
    console.log('═══════════════════════════════════════');
    console.log('User:', email);
    console.log('OTP CODE:', otp);
    console.log('Valid for: 10 minutes');
    console.log('═══════════════════════════════════════');
    
    // COMMENTED OUT: Send verification email
    // await emailService.sendVerificationEmail(email, otp, `${firstName} ${lastName}`);

    logger.info(`New user registered: ${email} (OTP: ${otp})`);

    res.status(201).json({
      success: true,
      message: 'Registration successful. Check terminal for OTP code.',
      data: {
        userId: user._id,
        email: user.email,
        requiresVerification: true,
        note: 'OTP printed in backend terminal (email service disabled)'
      }
    });

  } catch (error) {
    logger.error(`Registration error: ${error.message}`);
    next(error);
  }
};

// Also update the login function:

exports.login = async (req, res, next) => {
  try {
    const { email, password, role } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Find user based on role
    let user;
    if (role === 'organization') {
      user = await Organization.findOne({ email }).select('+password');
    } else {
      user = await User.findOne({ email }).select('+password');
    }

    // Check if user exists and password is correct
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if account is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated'
      });
    }

    // Generate OTP for 2FA
    const method = user.phone ? 'sms' : 'email';
    const contact = method === 'sms' ? user.phone : user.email;
    const otp = await otpService.generateOTP(user._id, contact, method);

    // TEMPORARY: Log OTP instead of sending
    console.log('═══════════════════════════════════════');
    console.log('🔐 LOGIN OTP');
    console.log('═══════════════════════════════════════');
    console.log('User:', email);
    console.log('OTP CODE:', otp);
    console.log('Method:', method);
    console.log('Valid for: 10 minutes');
    console.log('═══════════════════════════════════════');

    // COMMENTED OUT: Send OTP
    // if (method === 'sms') {
    //   await smsService.sendOTP(contact, otp);
    // } else {
    //   await emailService.sendOTP(contact, otp, user.firstName || user.organizationName);
    // }

    logger.info(`User login initiated: ${email} (OTP: ${otp})`);

    res.status(200).json({
      success: true,
      message: `OTP generated. Check backend terminal for code.`,
      data: {
        userId: user._id,
        requires2FA: true,
        method,
        note: 'OTP printed in backend terminal (email service disabled)'
      }
    });

  } catch (error) {
    logger.error(`Login error: ${error.message}`);
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/v1/auth/login
// @access  Public
exports.login = async (req, res, next) => {
  try {
    const { email, password, role } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Find user based on role
    let user;
    if (role === 'organization') {
      user = await Organization.findOne({ email }).select('+password');
    } else {
      user = await User.findOne({ email }).select('+password');
    }

    // Check if user exists and password is correct
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials'
      });
    }

    // Check if account is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated'
      });
    }

    // Generate OTP for 2FA
    const method = user.phone ? 'sms' : 'email';
    const contact = method === 'sms' ? user.phone : user.email;
    const otp = await otpService.generateOTP(user._id, contact, method);

    // Send OTP
    if (method === 'sms') {
      await smsService.sendOTP(contact, otp);
    } else {
      await emailService.sendOTP(contact, otp, user.firstName || user.organizationName);
    }

    logger.info(`User login initiated: ${email}`);

    res.status(200).json({
      success: true,
      message: `OTP sent to your ${method}`,
      data: {
        userId: user._id,
        requires2FA: true,
        method
      }
    });

  } catch (error) {
    logger.error(`Login error: ${error.message}`);
    next(error);
  }
};

// @desc    Verify OTP and complete login
// @route   POST /api/v1/auth/verify-otp
// @access  Public
exports.verifyOTP = async (req, res, next) => {
  try {
    const { userId, otp, purpose = 'login' } = req.body;

    // Verify OTP
    const isValid = await otpService.verifyOTP(userId, otp);

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired OTP'
      });
    }

    // Find user
    const user = await User.findById(userId) || await Organization.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Handle different OTP purposes
    if (purpose === 'email_verification') {
      user.isEmailVerified = true;
      await user.save();
    }

    // Update last login
    await user.updateLastLogin({
      ip: req.ip,
      device: req.headers['user-agent'],
      location: 'Lagos, Nigeria' // In production, use IP geolocation
    });

    // Generate tokens
    const accessToken = tokenService.generateAccessToken(user);
    const refreshToken = tokenService.generateRefreshToken(user);

    // Save refresh token
    user.refreshTokens = user.refreshTokens || [];
    user.refreshTokens.push({
      token: refreshToken,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    });
    await user.save();

    logger.info(`User authenticated: ${user.email}`);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName || null,
          lastName: user.lastName || null,
          organizationName: user.organizationName || null,
          role: user.role || 'organization',
          lastLogin: user.lastLogin
        },
        accessToken,
        refreshToken
      }
    });

  } catch (error) {
    logger.error(`OTP verification error: ${error.message}`);
    next(error);
  }
};

// @desc    Passwordless login (magic link)
// @route   POST /api/v1/auth/passwordless
// @access  Public
exports.passwordlessLogin = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email }) || await Organization.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email'
      });
    }

    // Generate magic link token
    const magicToken = tokenService.generateMagicLinkToken(user);
    const magicLink = `${process.env.FRONTEND_URL}/auth/magic-link?token=${magicToken}`;

    // Send magic link email
    await emailService.sendMagicLink(email, magicLink, user.firstName || user.organizationName);

    logger.info(`Magic link sent to: ${email}`);

    res.status(200).json({
      success: true,
      message: 'Magic link sent to your email'
    });

  } catch (error) {
    logger.error(`Passwordless login error: ${error.message}`);
    next(error);
  }
};

// @desc    Forgot password
// @route   POST /api/v1/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email }) || await Organization.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email'
      });
    }

    // Generate password reset token
    const resetToken = tokenService.generatePasswordResetToken();
    user.passwordResetToken = resetToken;
    user.passwordResetExpires = Date.now() + 3600000; // 1 hour
    await user.save({ validateBeforeSave: false });

    // Send reset email
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;
    await emailService.sendPasswordReset(email, resetUrl, user.firstName || user.organizationName);

    logger.info(`Password reset requested for: ${email}`);

    res.status(200).json({
      success: true,
      message: 'Password reset link sent to your email'
    });

  } catch (error) {
    logger.error(`Forgot password error: ${error.message}`);
    next(error);
  }
};

// @desc    Reset password
// @route   POST /api/v1/auth/reset-password
// @access  Public
exports.resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;

    const user = await User.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: Date.now() }
    }) || await Organization.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token'
      });
    }

    // Set new password
    user.password = newPassword;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    logger.info(`Password reset successful for: ${user.email}`);

    res.status(200).json({
      success: true,
      message: 'Password reset successful'
    });

  } catch (error) {
    logger.error(`Reset password error: ${error.message}`);
    next(error);
  }
};

// @desc    Logout
// @route   POST /api/v1/auth/logout
// @access  Private
exports.logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    // Remove refresh token
    await User.updateOne(
      { _id: req.user.id },
      { $pull: { refreshTokens: { token: refreshToken } } }
    );

    logger.info(`User logged out: ${req.user.email}`);

    res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
    logger.error(`Logout error: ${error.message}`);
    next(error);
  }
};

// @desc    Refresh access token
// @route   POST /api/v1/auth/refresh
// @access  Public
exports.refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token required'
      });
    }

    // Verify and decode refresh token
    const decoded = tokenService.verifyRefreshToken(refreshToken);

    // Find user
    const user = await User.findById(decoded.id) || await Organization.findById(decoded.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if refresh token exists and is valid
    const validToken = user.refreshTokens?.find(
      rt => rt.token === refreshToken && rt.expiresAt > new Date()
    );

    if (!validToken) {
      return res.status(401).json({
        success: false,
        message: 'Invalid refresh token'
      });
    }

    // Generate new access token
    const newAccessToken = tokenService.generateAccessToken(user);

    res.status(200).json({
      success: true,
      data: {
        accessToken: newAccessToken
      }
    });

  } catch (error) {
    logger.error(`Refresh token error: ${error.message}`);
    next(error);
  }
};