// File Path: mydata-ng-backend/src/models/OTP.js
// Location: src/models folder

const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'userModel'
  },
  userModel: {
    type: String,
    required: true,
    enum: ['User', 'Organization'],
    default: 'User'
  },
  otp: {
    type: String,
    required: true
  },
  contact: {
    type: String,
    required: true
  },
  method: {
    type: String,
    enum: ['email', 'sms'],
    default: 'email'
  },
  purpose: {
    type: String,
    enum: ['login', 'registration', 'password_reset', 'email_verification', 'phone_verification'],
    default: 'login'
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expires: 0 } // TTL index - MongoDB will auto-delete expired documents
  },
  isUsed: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0
  },
  maxAttempts: {
    type: Number,
    default: 5
  }
}, {
  timestamps: true
});

// Index for faster queries
otpSchema.index({ userId: 1, contact: 1 });
otpSchema.index({ expiresAt: 1 });

// Check if OTP is expired
otpSchema.methods.isExpired = function() {
  return this.expiresAt < new Date();
};

// Increment attempts
otpSchema.methods.incrementAttempts = async function() {
  this.attempts += 1;
  await this.save();
  return this.attempts >= this.maxAttempts;
};

const OTP = mongoose.model('OTP', otpSchema);

module.exports = OTP;