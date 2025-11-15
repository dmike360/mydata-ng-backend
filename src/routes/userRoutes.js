const express = require('express');
const router = express.Router();
const {
  getProfile,
  updateProfile,
  changePassword,
  getPermissions,
  getPermission,
  approvePermission,
  denyPermission,
  revokePermission,
  getAccessLogs,
  getAccessLog,
  getActivitySummary,
  deleteAccount,
  exportUserData
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { 
  validateUpdateProfile, 
  validateChangePassword,
  validateMongoId,
  validatePagination,
  validateDateRange
} = require('../middleware/validateMiddleware');

// All routes require authentication
router.use(protect);

// Profile routes
router.get('/me', getProfile);
router.put('/me', validateUpdateProfile, updateProfile);
router.delete('/me', deleteAccount);

// Password management
router.put('/change-password', validateChangePassword, changePassword);

// Data export
router.get('/export-data', exportUserData);

// Permissions routes
router.get('/permissions', validatePagination, getPermissions);
router.get('/permissions/:id', validateMongoId, getPermission);
router.put('/permissions/:id/approve', validateMongoId, approvePermission);
router.put('/permissions/:id/deny', validateMongoId, denyPermission);
router.put('/permissions/:id/revoke', validateMongoId, revokePermission);

// Access logs routes
router.get('/access-logs', validatePagination, validateDateRange, getAccessLogs);
router.get('/access-logs/:id', validateMongoId, getAccessLog);

// Activity summary
router.get('/activity-summary', getActivitySummary);

module.exports = router;