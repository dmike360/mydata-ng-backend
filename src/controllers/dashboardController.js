// File Path: mydata-ng-backend/src/controllers/dashboardController.js
// Location: src/controllers folder

const User = require('../models/User');
const Permission = require('../models/Permission');
const AccessLog = require('../models/AccessLog');
const logger = require('../utils/logger');

// @desc    Get dashboard overview
// @route   GET /api/v1/dashboard
// @access  Private
exports.getDashboardOverview = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Get counts
    const [
      activePermissions,
      totalAccessRequests,
      connectedApps,
      recentLogs
    ] = await Promise.all([
      Permission.countDocuments({ 
        userId, 
        status: 'approved',
        expiresAt: { $gt: new Date() }
      }),
      AccessLog.countDocuments({ userId }),
      Permission.distinct('organizationId', { 
        userId, 
        status: 'approved' 
      }).then(orgs => orgs.length),
      AccessLog.find({ userId })
        .sort({ timestamp: -1 })
        .limit(5)
        .populate('organizationId', 'organizationName logo')
    ]);

    // Calculate security score
    const user = await User.findById(userId);
    let securityScore = 50; // Base score

    if (user.isEmailVerified) securityScore += 15;
    if (user.isPhoneVerified) securityScore += 10;
    if (user.twoFactorEnabled) securityScore += 20;
    if (user.password) securityScore += 5;

    // Get expiring permissions
    const expiringPermissions = await Permission.findExpiringSoon(userId, 7);

    // Get pending permission requests
    const pendingRequests = await Permission.countDocuments({
      userId,
      status: 'pending'
    });

    res.status(200).json({
      success: true,
      data: {
        stats: {
          activePermissions,
          totalAccessRequests,
          connectedApps,
          securityScore: Math.min(securityScore, 100),
          pendingRequests
        },
        recentActivity: recentLogs,
        expiringPermissions: expiringPermissions.length,
        alerts: {
          expiringPermissions: expiringPermissions.length > 0,
          pendingRequests: pendingRequests > 0,
          securityScore: securityScore < 70
        }
      }
    });
  } catch (error) {
    logger.error(`Get dashboard overview error: ${error.message}`);
    next(error);
  }
};

// @desc    Get permission statistics
// @route   GET /api/v1/dashboard/permissions/stats
// @access  Private
exports.getPermissionStats = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { days = 30 } = req.query;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Permission status breakdown
    const statusBreakdown = await Permission.aggregate([
      {
        $match: { userId: userId }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Permissions by data type
    const dataTypeBreakdown = await Permission.aggregate([
      {
        $match: { 
          userId: userId,
          status: 'approved'
        }
      },
      {
        $group: {
          _id: '$dataType',
          count: { $sum: 1 }
        }
      }
    ]);

    // Recent permission activity
    const recentActivity = await Permission.aggregate([
      {
        $match: {
          userId: userId,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
          },
          approved: {
            $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] }
          },
          denied: {
            $sum: { $cond: [{ $eq: ['$status', 'denied'] }, 1, 0] }
          },
          pending: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
          }
        }
      },
      {
        $sort: { '_id.date': 1 }
      }
    ]);

    // Top organizations by permissions
    const topOrganizations = await Permission.aggregate([
      {
        $match: {
          userId: userId,
          status: 'approved'
        }
      },
      {
        $group: {
          _id: '$organizationId',
          permissionCount: { $sum: 1 },
          dataTypes: { $addToSet: '$dataType' }
        }
      },
      {
        $lookup: {
          from: 'organizations',
          localField: '_id',
          foreignField: '_id',
          as: 'organization'
        }
      },
      {
        $unwind: '$organization'
      },
      {
        $project: {
          organizationName: '$organization.organizationName',
          logo: '$organization.logo',
          permissionCount: 1,
          dataTypes: 1
        }
      },
      {
        $sort: { permissionCount: -1 }
      },
      {
        $limit: 5
      }
    ]);

    res.status(200).json({
      success: true,
      data: {
        statusBreakdown,
        dataTypeBreakdown,
        recentActivity,
        topOrganizations
      }
    });
  } catch (error) {
    logger.error(`Get permission stats error: ${error.message}`);
    next(error);
  }
};

// @desc    Get access log statistics
// @route   GET /api/v1/dashboard/access/stats
// @access  Private
exports.getAccessStats = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { days = 30 } = req.query;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Total accesses by day
    const accessTrend = await AccessLog.aggregate([
      {
        $match: {
          userId: userId,
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } }
          },
          totalAccess: { $sum: 1 },
          successfulAccess: {
            $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] }
          },
          failedAccess: {
            $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
          },
          uniqueOrganizations: { $addToSet: '$organizationId' }
        }
      },
      {
        $project: {
          date: '$_id.date',
          totalAccess: 1,
          successfulAccess: 1,
          failedAccess: 1,
          uniqueOrganizations: { $size: '$uniqueOrganizations' }
        }
      },
      {
        $sort: { date: 1 }
      }
    ]);

    // Access by data type
    const accessByDataType = await AccessLog.aggregate([
      {
        $match: {
          userId: userId,
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$dataType',
          count: { $sum: 1 },
          readAccess: {
            $sum: { $cond: [{ $eq: ['$action', 'read'] }, 1, 0] }
          },
          writeAccess: {
            $sum: { $cond: [{ $eq: ['$action', 'write'] }, 1, 0] }
          }
        }
      }
    ]);

    // Access by organization
    const accessByOrganization = await AccessLog.aggregate([
      {
        $match: {
          userId: userId,
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$organizationId',
          accessCount: { $sum: 1 },
          lastAccess: { $max: '$timestamp' }
        }
      },
      {
        $lookup: {
          from: 'organizations',
          localField: '_id',
          foreignField: '_id',
          as: 'organization'
        }
      },
      {
        $unwind: '$organization'
      },
      {
        $project: {
          organizationName: '$organization.organizationName',
          logo: '$organization.logo',
          accessCount: 1,
          lastAccess: 1
        }
      },
      {
        $sort: { accessCount: -1 }
      },
      {
        $limit: 10
      }
    ]);

    // Peak access hours
    const peakHours = await AccessLog.aggregate([
      {
        $match: {
          userId: userId,
          timestamp: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: { $hour: '$timestamp' },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    res.status(200).json({
      success: true,
      data: {
        accessTrend,
        accessByDataType,
        accessByOrganization,
        peakHours
      }
    });
  } catch (error) {
    logger.error(`Get access stats error: ${error.message}`);
    next(error);
  }
};

// @desc    Get security insights
// @route   GET /api/v1/dashboard/security
// @access  Private
exports.getSecurityInsights = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const user = await User.findById(userId);

    // Security checklist
    const securityChecklist = {
      emailVerified: user.isEmailVerified,
      phoneVerified: user.isPhoneVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      strongPassword: !!user.password,
      recentPasswordChange: user.passwordChangedAt ? 
        (Date.now() - new Date(user.passwordChangedAt)) < (90 * 24 * 60 * 60 * 1000) : false
    };

    // Calculate overall security score
    const scoreMap = {
      emailVerified: 20,
      phoneVerified: 15,
      twoFactorEnabled: 25,
      strongPassword: 20,
      recentPasswordChange: 20
    };

    let securityScore = 0;
    Object.keys(securityChecklist).forEach(key => {
      if (securityChecklist[key]) {
        securityScore += scoreMap[key];
      }
    });

    // Check for suspicious activity
    const anomalies = await AccessLog.detectAnomalies(userId);
    
    // Get failed access attempts
    const failedAttempts = await AccessLog.countDocuments({
      userId,
      status: 'failed',
      timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    // Get unusual access patterns
    const suspiciousLogs = await AccessLog.find({
      userId,
      'securityFlags.suspiciousActivity': true,
      timestamp: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
    }).limit(10);

    // Recommendations
    const recommendations = [];
    if (!user.isEmailVerified) recommendations.push('Verify your email address');
    if (!user.isPhoneVerified) recommendations.push('Verify your phone number');
    if (!user.twoFactorEnabled) recommendations.push('Enable two-factor authentication');
    if (failedAttempts > 5) recommendations.push('Review recent failed access attempts');
    if (anomalies.length > 0) recommendations.push('Unusual access patterns detected');

    res.status(200).json({
      success: true,
      data: {
        securityScore,
        securityChecklist,
        anomalies,
        failedAttempts,
        suspiciousActivity: suspiciousLogs,
        recommendations,
        lastPasswordChange: user.passwordChangedAt,
        accountAge: Math.floor((Date.now() - user.createdAt) / (24 * 60 * 60 * 1000))
      }
    });
  } catch (error) {
    logger.error(`Get security insights error: ${error.message}`);
    next(error);
  }
};

// @desc    Get expiring permissions alert
// @route   GET /api/v1/dashboard/alerts
// @access  Private
exports.getAlerts = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Expiring permissions
    const expiringPermissions = await Permission.findExpiringSoon(userId, 7);

    // Pending requests
    const pendingRequests = await Permission.find({
      userId,
      status: 'pending'
    }).populate('organizationId', 'organizationName');

    // Suspicious activity
    const suspiciousActivity = await AccessLog.find({
      userId,
      'securityFlags.suspiciousActivity': true,
      timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    }).limit(5);

    // Failed login attempts (from access logs with failed status)
    const failedAttempts = await AccessLog.countDocuments({
      userId,
      status: 'failed',
      timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    const alerts = [];

    if (expiringPermissions.length > 0) {
      alerts.push({
        type: 'warning',
        category: 'permissions',
        message: `${expiringPermissions.length} permission(s) expiring soon`,
        count: expiringPermissions.length,
        data: expiringPermissions
      });
    }

    if (pendingRequests.length > 0) {
      alerts.push({
        type: 'info',
        category: 'permissions',
        message: `${pendingRequests.length} pending permission request(s)`,
        count: pendingRequests.length,
        data: pendingRequests
      });
    }

    if (suspiciousActivity.length > 0) {
      alerts.push({
        type: 'danger',
        category: 'security',
        message: 'Suspicious activity detected',
        count: suspiciousActivity.length,
        data: suspiciousActivity
      });
    }

    if (failedAttempts > 5) {
      alerts.push({
        type: 'warning',
        category: 'security',
        message: `${failedAttempts} failed access attempt(s) in the last 24 hours`,
        count: failedAttempts
      });
    }

    res.status(200).json({
      success: true,
      data: alerts,
      total: alerts.length
    });
  } catch (error) {
    logger.error(`Get alerts error: ${error.message}`);
    next(error);
  }
};