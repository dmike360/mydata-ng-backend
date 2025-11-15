// File Path: mydata-ng-backend/src/models/AccessLog.js
// Location: src/models folder

const mongoose = require('mongoose');

const accessLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true,
    index: true
  },
  permissionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Permission',
    required: true,
    index: true
  },
  action: {
    type: String,
    enum: ['read', 'write', 'update', 'delete', 'download', 'share', 'export'],
    required: true
  },
  dataType: {
    type: String,
    enum: ['personal', 'financial', 'health', 'location', 'contacts', 'documents', 'biometric', 'other'],
    required: true
  },
  dataCategories: [{
    type: String
  }],
  dataAccessed: {
    fields: [String], // Specific fields accessed
    recordCount: Number, // Number of records accessed
    size: Number // Size in bytes
  },
  purpose: {
    type: String,
    required: true,
    maxlength: 500
  },
  accessMethod: {
    type: String,
    enum: ['api', 'web', 'mobile', 'batch', 'manual'],
    default: 'api'
  },
  status: {
    type: String,
    enum: ['success', 'failed', 'denied', 'partial'],
    default: 'success'
  },
  result: {
    success: Boolean,
    recordsAccessed: Number,
    errorMessage: String
  },
  requestDetails: {
    endpoint: String,
    method: String,
    params: mongoose.Schema.Types.Mixed,
    headers: mongoose.Schema.Types.Mixed
  },
  metadata: {
    ipAddress: {
      type: String,
      required: true
    },
    userAgent: String,
    device: String,
    location: {
      country: String,
      region: String,
      city: String,
      coordinates: {
        latitude: Number,
        longitude: Number
      }
    },
    sessionId: String
  },
  duration: {
    type: Number, // Duration in milliseconds
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  },
  responseTime: {
    type: Number // Response time in milliseconds
  },
  bytesSent: {
    type: Number,
    default: 0
  },
  compliance: {
    gdprCompliant: {
      type: Boolean,
      default: true
    },
    auditRequired: {
      type: Boolean,
      default: false
    },
    dataMinimization: {
      type: Boolean,
      default: true
    }
  },
  securityFlags: {
    suspiciousActivity: {
      type: Boolean,
      default: false
    },
    unusualPattern: {
      type: Boolean,
      default: false
    },
    multipleFailed: {
      type: Boolean,
      default: false
    },
    notes: String
  },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
    index: { expires: 0 } // TTL index
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes for common queries
accessLogSchema.index({ userId: 1, timestamp: -1 });
accessLogSchema.index({ organizationId: 1, timestamp: -1 });
accessLogSchema.index({ permissionId: 1, timestamp: -1 });
accessLogSchema.index({ dataType: 1, action: 1 });
accessLogSchema.index({ status: 1, timestamp: -1 });
accessLogSchema.index({ 'securityFlags.suspiciousActivity': 1 });
accessLogSchema.index({ timestamp: -1 });

// Virtual for formatted timestamp
accessLogSchema.virtual('formattedTime').get(function() {
  return this.timestamp.toLocaleString();
});

// Virtual for access summary
accessLogSchema.virtual('summary').get(function() {
  return `${this.action} access to ${this.dataType} data by ${this.organizationId}`;
});

// Static method to log access
accessLogSchema.statics.logAccess = async function(logData) {
  try {
    const log = await this.create(logData);
    
    // Check for suspicious patterns
    await this.checkSuspiciousActivity(logData.userId, logData.organizationId);
    
    return log;
  } catch (error) {
    console.error('Error logging access:', error);
    throw error;
  }
};

// Static method to check for suspicious activity
accessLogSchema.statics.checkSuspiciousActivity = async function(userId, organizationId) {
  const recentLogs = await this.find({
    userId,
    organizationId,
    timestamp: { $gte: new Date(Date.now() - 60 * 60 * 1000) } // Last hour
  });

  // Flag if more than 100 accesses in the last hour
  if (recentLogs.length > 100) {
    await this.updateMany(
      { 
        userId,
        organizationId,
        timestamp: { $gte: new Date(Date.now() - 60 * 60 * 1000) }
      },
      {
        $set: {
          'securityFlags.unusualPattern': true,
          'securityFlags.notes': 'High frequency access detected'
        }
      }
    );
  }

  // Check for multiple failed attempts
  const failedAttempts = recentLogs.filter(log => log.status === 'failed').length;
  if (failedAttempts > 5) {
    await this.updateMany(
      {
        userId,
        organizationId,
        status: 'failed',
        timestamp: { $gte: new Date(Date.now() - 60 * 60 * 1000) }
      },
      {
        $set: {
          'securityFlags.multipleFailed': true,
          'securityFlags.suspiciousActivity': true,
          'securityFlags.notes': 'Multiple failed access attempts'
        }
      }
    );
  }
};

// Static method to get user activity summary
accessLogSchema.statics.getUserActivitySummary = async function(userId, days = 30) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const summary = await this.aggregate([
    {
      $match: {
        userId: mongoose.Types.ObjectId(userId),
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          organizationId: '$organizationId',
          dataType: '$dataType',
          action: '$action'
        },
        count: { $sum: 1 },
        lastAccess: { $max: '$timestamp' },
        totalBytes: { $sum: '$bytesSent' }
      }
    },
    {
      $lookup: {
        from: 'organizations',
        localField: '_id.organizationId',
        foreignField: '_id',
        as: 'organization'
      }
    },
    {
      $sort: { count: -1 }
    }
  ]);

  return summary;
};

// Static method to get organization access stats
accessLogSchema.statics.getOrganizationStats = async function(organizationId, days = 30) {
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const stats = await this.aggregate([
    {
      $match: {
        organizationId: mongoose.Types.ObjectId(organizationId),
        timestamp: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
          dataType: '$dataType'
        },
        totalAccess: { $sum: 1 },
        successfulAccess: {
          $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] }
        },
        failedAccess: {
          $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
        },
        avgDuration: { $avg: '$duration' }
      }
    },
    {
      $sort: { '_id.date': 1 }
    }
  ]);

  return stats;
};

// Static method to detect anomalies
accessLogSchema.statics.detectAnomalies = async function(userId) {
  const logs = await this.find({
    userId,
    timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
  });

  const anomalies = [];

  // Check for unusual times
  const nightAccess = logs.filter(log => {
    const hour = log.timestamp.getHours();
    return hour >= 0 && hour < 6;
  });
  
  if (nightAccess.length > 10) {
    anomalies.push({
      type: 'unusual_time',
      description: 'High number of accesses during night hours',
      count: nightAccess.length
    });
  }

  // Check for rapid successive accesses
  logs.sort((a, b) => a.timestamp - b.timestamp);
  let rapidAccess = 0;
  for (let i = 1; i < logs.length; i++) {
    const timeDiff = logs[i].timestamp - logs[i-1].timestamp;
    if (timeDiff < 1000) { // Less than 1 second apart
      rapidAccess++;
    }
  }

  if (rapidAccess > 20) {
    anomalies.push({
      type: 'rapid_access',
      description: 'Unusually rapid successive accesses',
      count: rapidAccess
    });
  }

  return anomalies;
};

const AccessLog = mongoose.model('AccessLog', accessLogSchema);

module.exports = AccessLog;