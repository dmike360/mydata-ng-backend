// File Path: mydata-ng-backend/src/services/tokenService.js
// Location: src/services folder

const jwt = require('jsonwebtoken');
const crypto = require('crypto');

class TokenService {
  // Generate access token (short-lived)
  generateAccessToken(user) {
    return jwt.sign(
      {
        id: user._id,
        email: user.email,
        role: user.role || 'organization'
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRE || '7d'
      }
    );
  }

  // Generate refresh token (long-lived)
  generateRefreshToken(user) {
    return jwt.sign(
      {
        id: user._id,
        type: 'refresh'
      },
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_REFRESH_EXPIRE || '30d'
      }
    );
  }

  // Verify access token
  verifyAccessToken(token) {
    try {
      return jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  // Verify refresh token
  verifyRefreshToken(token) {
    try {
      return jwt.verify(
        token,
        process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
      );
    } catch (error) {
      throw new Error('Invalid or expired refresh token');
    }
  }

  // Generate magic link token for passwordless login
  generateMagicLinkToken(user) {
    return jwt.sign(
      {
        id: user._id,
        email: user.email,
        type: 'magic-link'
      },
      process.env.JWT_SECRET,
      {
        expiresIn: '15m' // Magic links expire in 15 minutes
      }
    );
  }

  // Generate password reset token
  generatePasswordResetToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  // Generate email verification token
  generateEmailVerificationToken() {
    return crypto.randomBytes(32).toString('hex');
  }
}

module.exports = new TokenService();