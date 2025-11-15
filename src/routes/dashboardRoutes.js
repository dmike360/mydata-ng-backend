const express = require('express');
const router = express.Router();
const {
  getDashboardOverview,
  getPermissionStats,
  getAccessStats,
  getSecurityInsights,
  getAlerts
} = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');

// All routes require authentication
router.use(protect);

// Dashboard routes
router.get('/', getDashboardOverview);
router.get('/permissions/stats', getPermissionStats);
router.get('/access/stats', getAccessStats);
router.get('/security', getSecurityInsights);
router.get('/alerts', getAlerts);

module.exports = router;