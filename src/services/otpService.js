// File Path: mydata-ng-backend/src/services/otpService.js
// OTP temporarily disabled for testing/login without OTP

class OTPService {
  // Generate OTP (bypassed)
  async generateOTP(userId, contact, method = 'email') {
    console.log(`⚠️ OTP generation bypassed for user: ${userId}`);
    return '000000'; // dummy OTP for testing
  }

  // Verify OTP (always true)
  async verifyOTP(userId, otpCode) {
    console.log(`⚠️ OTP verification bypassed for user: ${userId}`);
    return true; // automatically pass verification
  }

  // Resend OTP (bypassed)
  async resendOTP(userId, contact, method = 'email') {
    console.log(`⚠️ OTP resend bypassed for user: ${userId}`);
    return '000000';
  }

  // Cleanup (optional — left functional)
  async cleanupExpiredOTPs() {
    console.log('⚠️ OTP cleanup bypassed');
    return 0;
  }
}

module.exports = new OTPService();
