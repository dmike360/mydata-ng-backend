// File Path: mydata-ng-backend/src/services/smsService.js
// Location: src/services folder

const logger = require('../utils/logger');

class SMSService {
  constructor() {
    // Check if Twilio is configured
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      try {
        const twilio = require('twilio');
        this.client = twilio(
          process.env.TWILIO_ACCOUNT_SID,
          process.env.TWILIO_AUTH_TOKEN
        );
        this.from = process.env.TWILIO_PHONE_NUMBER;
        logger.info('Twilio SMS service configured');
      } catch (error) {
        logger.warn('Twilio module not installed or configuration failed');
        this.client = null;
      }
    } else {
      logger.warn('Twilio credentials not configured - SMS disabled');
      this.client = null;
    }
  }

  // Send SMS
  async sendSMS(to, message) {
    try {
      if (!this.client) {
        // SMS not configured - log instead
        logger.info('📱 SMS DISABLED - Would send to:', to);
        logger.info('📱 Message:', message);
        console.log('═══════════════════════════════════════');
        console.log('📱 SMS SERVICE DISABLED');
        console.log('═══════════════════════════════════════');
        console.log('To:', to);
        console.log('Message:', message);
        console.log('═══════════════════════════════════════');
        return { success: true, note: 'SMS service disabled - logged to console' };
      }

      const result = await this.client.messages.create({
        body: message,
        from: this.from,
        to: to
      });

      logger.info(`SMS sent to ${to}: ${result.sid}`);
      return result;
    } catch (error) {
      logger.error(`SMS send error: ${error.message}`);
      // Don't throw - just log
      console.log('⚠️ SMS failed, but continuing...');
      return { success: false, error: error.message };
    }
  }

  // Send OTP via SMS
  async sendOTP(phone, otp) {
    const message = `Your MyData NG verification code is: ${otp}. This code will expire in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes.`;
    return await this.sendSMS(phone, message);
  }

  // Send login alert
  async sendLoginAlert(phone, location) {
    const message = `New login to your MyData NG account from ${location}. If this wasn't you, please secure your account immediately.`;
    return await this.sendSMS(phone, message);
  }

  // Send password reset alert
  async sendPasswordResetAlert(phone) {
    const message = `Your MyData NG password has been reset. If you didn't do this, please contact support immediately.`;
    return await this.sendSMS(phone, message);
  }
}

module.exports = new SMSService();