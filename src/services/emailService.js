// File Path: mydata-ng-backend/src/services/emailService.js
// Location: src/services folder

const nodemailer = require('nodemailer');
// File Path: mydata-ng-backend/src/services/emailService.js
// Location: src/services folder

const logger = require('../utils/logger');

class EmailService {
  constructor() {
    try {
      const nodemailer = require('nodemailer');
      
      // Create transporter based on environment
      if (process.env.SENDGRID_API_KEY) {
        // Using SendGrid
        this.transporter = nodemailer.createTransport({
          host: 'smtp.sendgrid.net',
          port: 587,
          auth: {
            user: 'apikey',
            pass: process.env.SENDGRID_API_KEY
          }
        });
        logger.info('Email service configured with SendGrid');
      } else if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD) {
        // Using Gmail or custom SMTP
        this.transporter = nodemailer.createTransport({
          host: process.env.EMAIL_HOST,
          port: parseInt(process.env.EMAIL_PORT) || 587,
          secure: false,
          auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASSWORD
          }
        });
        logger.info('Email service configured with SMTP');
      } else {
        logger.warn('Email service not configured - emails will be logged to console');
        this.transporter = null;
      }
    } catch (error) {
      logger.error('Failed to initialize email service:', error.message);
      this.transporter = null;
    }
  }

  // Send email
  async sendEmail(options) {
    try {
      if (!this.transporter) {
        // Email not configured - log instead
        logger.info('📧 EMAIL DISABLED - Would send email:');
        logger.info('To:', options.to);
        logger.info('Subject:', options.subject);
        console.log('═══════════════════════════════════════');
        console.log('📧 EMAIL SERVICE DISABLED');
        console.log('═══════════════════════════════════════');
        console.log('To:', options.to);
        console.log('Subject:', options.subject);
        console.log('Content:', options.text || 'HTML email');
        console.log('═══════════════════════════════════════');
        return { success: true, note: 'Email service disabled - logged to console' };
      }

      const mailOptions = {
        from: `${process.env.EMAIL_FROM_NAME || 'MyData NG'} <${process.env.EMAIL_FROM}>`,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text
      };

      const info = await this.transporter.sendMail(mailOptions);
      logger.info(`Email sent to ${options.to}: ${info.messageId}`);
      return info;
    } catch (error) {
      logger.error(`Email send error: ${error.message}`);
      // Don't throw - just log
      console.log('⚠️ Email failed, but continuing...');
      return { success: false, error: error.message };
    }
  }

  // Send OTP email
  async sendOTP(email, otp, name) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .otp-box { background: white; border: 2px solid #2563eb; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb; margin: 20px 0; border-radius: 8px; }
          .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>MyData NG</h1>
            <p>Your Data Privacy Platform</p>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>Your verification code is:</p>
            <div class="otp-box">${otp}</div>
            <p>This code will expire in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes.</p>
            <p>If you didn't request this code, please ignore this email.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} MyData NG. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject: 'Your Verification Code - MyData NG',
      html
    });
  }

  // Send verification email
  async sendVerificationEmail(email, otp, name) {
    await this.sendOTP(email, otp, name);
  }

  // Send password reset email
  async sendPasswordReset(email, resetUrl, name) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; background: #2563eb; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Password Reset Request</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>You requested to reset your password. Click the button below to proceed:</p>
            <a href="${resetUrl}" class="button">Reset Password</a>
            <p>This link will expire in 1 hour.</p>
            <p>If you didn't request this, please ignore this email.</p>
            <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">
              Or copy this link: <br>${resetUrl}
            </p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} MyData NG. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject: 'Password Reset Request - MyData NG',
      html
    });
  }

  // Send magic link for passwordless login
  async sendMagicLink(email, magicLink, name) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; background: #2563eb; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Sign In to MyData NG</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>Click the button below to sign in to your account:</p>
            <a href="${magicLink}" class="button">Sign In</a>
            <p>This link will expire in 15 minutes.</p>
            <p>If you didn't request this, please ignore this email.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} MyData NG. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject: 'Your Magic Link - MyData NG',
      html
    });
  }

  // Send welcome email
  async sendWelcomeEmail(email, name) {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 50%, #0f172a 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9fafb; padding: 30px; border-radius: 0 0 10px 10px; }
          .footer { text-align: center; margin-top: 20px; color: #6b7280; font-size: 14px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to MyData NG! 🎉</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>Welcome to MyData NG - Your Data Privacy Management Platform!</p>
            <p>You can now:</p>
            <ul>
              <li>Manage your data permissions</li>
              <li>View access logs</li>
              <li>Control who accesses your information</li>
              <li>Enable two-factor authentication</li>
            </ul>
            <p>Thank you for trusting us with your data privacy!</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} MyData NG. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject: 'Welcome to MyData NG!',
      html
    });
  }
}

module.exports = new EmailService();