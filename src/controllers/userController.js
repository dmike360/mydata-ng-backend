// File Path: mydata-ng-backend/src/controllers/userController.js
// Location: src/controllers folder

const User = require('../models/User');
const Permission = require('../models/Permission');
const AccessLog = require('../models/AccessLog');
const logger = require('../utils/logger');

// @desc    Get current user profile
// @route   GET /api/v1/users/me
// @access  Private
exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    logger.error(`Get profile error: ${error.message}`);
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/v1/users/me
// @access  Private
exports.updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ['firstName', 'lastName', 'phone', 'profilePicture'];
    const updates = {};

    // Filter allowed fields
    Object.keys(req.body).forEach(key => {
      if (allowedFields.includes(key)) {
        updates[key] = req.body[key];
      }
    });

    const user = await User.findByIdAndUpdate(
      req.user.id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    logger.info(`User profile updated: ${user.email}`);

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: user
    });
  } catch (error) {
    logger.error(`Update profile error: ${error.message}`);
    next(error);
  }
};

// @desc    Change password
// @route   PUT /api/v1/users/change-password
// @access  Private
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await User.findById(req.user.id).select('+password');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check current password
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    logger.info(`Password changed for user: ${user.email}`);

    res.status(200).json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    logger.error(`Change password error: ${error.message}`);
    next(error);
  }
};

// @desc    Get user permissions
// @route   GET /api/v1/users/permissions
// @access  Private
exports.getPermissions = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;

    const query = { userId: req.user.id };
    if (status) query.status = status;

    const permissions = await Permission.find(query)
      .populate('organizationId', 'organizationName email logo')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Permission.countDocuments(query);

    res.status(200).json({
      success: true,
      data: permissions,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error(`Get permissions error: ${error.message}`);
    next(error);
  }
};

// @desc    Get specific permission
// @route   GET /api/v1/users/permissions/:id
// @access  Private
exports.getPermission = async (req, res, next) => {
  try {
    const permission = await Permission.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).populate('organizationId', 'organizationName email logo contactPerson');

    if (!permission) {
      return res.status(404).json({
        success: false,
        message: 'Permission not found'
      });
    }

    res.status(200).json({
      success: true,
      data: permission
    });
  } catch (error) {
    logger.error(`Get permission error: ${error.message}`);
    next(error);
  }
};

// @desc    Approve permission request
// @route   PUT /api/v1/users/permissions/:id/approve
// @access  Private
exports.approvePermission = async (req, res, next) => {
  try {
    const permission = await Permission.findOne({
      _id: req.params.id,
      userId: req.user.id,
      status: 'pending'
    });

    if (!permission) {
      return res.status(404).json({
        success: false,
        message: 'Permission request not found or already processed'
      });
    }

    await permission.approve(req.user.id);

    logger.info(`Permission approved: ${permission._id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Permission approved successfully',
      data: permission
    });
  } catch (error) {
    logger.error(`Approve permission error: ${error.message}`);
    next(error);
  }
};

// @desc    Deny permission request
// @route   PUT /api/v1/users/permissions/:id/deny
// @access  Private
exports.denyPermission = async (req, res, next) => {
  try {
    const { reason } = req.body;

    const permission = await Permission.findOne({
      _id: req.params.id,
      userId: req.user.id,
      status: 'pending'
    });

    if (!permission) {
      return res.status(404).json({
        success: false,
        message: 'Permission request not found or already processed'
      });
    }

    await permission.deny(req.user.id, reason);

    logger.info(`Permission denied: ${permission._id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Permission denied',
      data: permission
    });
  } catch (error) {
    logger.error(`Deny permission error: ${error.message}`);
    next(error);
  }
};

// @desc    Revoke permission
// @route   PUT /api/v1/users/permissions/:id/revoke
// @access  Private
exports.revokePermission = async (req, res, next) => {
  try {
    const { reason } = req.body;

    const permission = await Permission.findOne({
      _id: req.params.id,
      userId: req.user.id,
      status: 'approved'
    });

    if (!permission) {
      return res.status(404).json({
        success: false,
        message: 'Active permission not found'
      });
    }

    await permission.revoke(req.user.id, reason);

    logger.info(`Permission revoked: ${permission._id} by user: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Permission revoked successfully',
      data: permission
    });
  } catch (error) {
    logger.error(`Revoke permission error: ${error.message}`);
    next(error);
  }
};

// @desc    Get access logs
// @route   GET /api/v1/users/access-logs
// @access  Private
exports.getAccessLogs = async (req, res, next) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      dataType, 
      action,
      organizationId,
      startDate,
      endDate
    } = req.query;

    const query = { userId: req.user.id };
    
    if (dataType) query.dataType = dataType;
    if (action) query.action = action;
    if (organizationId) query.organizationId = organizationId;
    
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) query.timestamp.$gte = new Date(startDate);
      if (endDate) query.timestamp.$lte = new Date(endDate);
    }

    const logs = await AccessLog.find(query)
      .populate('organizationId', 'organizationName email logo')
      .sort({ timestamp: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await AccessLog.countDocuments(query);

    res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error(`Get access logs error: ${error.message}`);
    next(error);
  }
};

// @desc    Get access log details
// @route   GET /api/v1/users/access-logs/:id
// @access  Private
exports.getAccessLog = async (req, res, next) => {
  try {
    const log = await AccessLog.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).populate('organizationId permissionId');

    if (!log) {
      return res.status(404).json({
        success: false,
        message: 'Access log not found'
      });
    }

    res.status(200).json({
      success: true,
      data: log
    });
  } catch (error) {
    logger.error(`Get access log error: ${error.message}`);
    next(error);
  }
};

// @desc    Get activity summary
// @route   GET /api/v1/users/activity-summary
// @access  Private
exports.getActivitySummary = async (req, res, next) => {
  try {
    const { days = 30 } = req.query;

    const summary = await AccessLog.getUserActivitySummary(req.user.id, parseInt(days));

    res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    logger.error(`Get activity summary error: ${error.message}`);
    next(error);
  }
};

// @desc    Delete user account
// @route   DELETE /api/v1/users/me
// @access  Private
exports.deleteAccount = async (req, res, next) => {
  try {
    const { password, confirmDelete } = req.body;

    if (!confirmDelete || confirmDelete !== 'DELETE') {
      return res.status(400).json({
        success: false,
        message: 'Please confirm account deletion by typing "DELETE"'
      });
    }

    // Verify password
    const user = await User.findById(req.user.id).select('+password');
    const isMatch = await user.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Incorrect password'
      });
    }

    // Soft delete - mark as deleted
    user.isDeleted = true;
    user.isActive = false;
    user.email = `deleted_${Date.now()}_${user.email}`;
    await user.save();

    // Revoke all active permissions
    await Permission.updateMany(
      { userId: req.user.id, status: 'approved' },
      { 
        status: 'revoked',
        revokedAt: new Date()
      }
    );

    logger.info(`User account deleted: ${req.user.id}`);

    res.status(200).json({
      success: true,
      message: 'Account deleted successfully'
    });
  } catch (error) {
    logger.error(`Delete account error: ${error.message}`);
    next(error);
  }
};

// @desc    Export user data
// @route   GET /api/v1/users/export-data
// @access  Private
exports.exportUserData = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    const permissions = await Permission.find({ userId: req.user.id });
    const accessLogs = await AccessLog.find({ userId: req.user.id }).limit(1000);

    const exportData = {
      user: user,
      permissions: permissions,
      recentAccessLogs: accessLogs,
      exportedAt: new Date(),
      format: 'JSON'
    };

    logger.info(`User data exported: ${req.user.id}`);

    res.status(200).json({
      success: true,
      data: exportData
    });
  } catch (error) {
    logger.error(`Export data error: ${error.message}`);
    next(error);
  }
};