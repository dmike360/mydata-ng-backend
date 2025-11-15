// File Path: mydata-ng-backend/src/models/Permission.js
// Location: src/models folder

const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: [true, 'Organization ID is required'],
    index: true
  },
  dataType: {
    type: String,
    enum: ['personal', 'financial', 'health', 'location', 'contacts', 'documents', 'biometric', 'other'],
    required: [true, 'Data type is required']
  },
  dataCategories: [{
    type: String,
    enum: [
      'name', 'email', 'phone', 'address', 'dob', 'gender',
      'bank_details', 'credit_card', 'transaction_history',
      'medical_records', 'prescriptions', 'health_metrics',
      'gps_location', 'home_address', 'work_address',
      'contact_list', 'social_connections',
      'id_documents', 'certificates', 'licenses',
      'fingerprint', 'face_data', 'voice_data',
      'other'
    ]
  }],
  accessLevel: {
    type: String,
    enum: ['read', 'write', 'full', 'limited'],
    default: 'read',
    required: true
  },
  purpose: {
    type: String,
    required: [true, 'Purpose is required'],
    maxlength: [500, 'Purpose cannot exceed 500 characters']
  },
  legalBasis: {
    type: String,
    enum: ['consent', 'contract', 'legal_obligation', 'vital_interest', 'public_task', 'legitimate_interest'],
    default: 'consent'
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'denied', 'revoked', 'expired'],
    default: 'pending',
    index: true
  },
  requestedAt: {
    type: Date,
    default: Date.now
  },
  respondedAt: {
    type: Date
  },
  grantedAt: {
    type: Date
  },
  revokedAt: {
    type: Date
  },
  expiresAt: {
    type: Date,
    required: [true, 'Expiry date is required']
  },
  autoRenew: {
    type: Boolean,
    default: false
  },
  conditions: [{
    type: {
      type: String,
      enum: ['time_limit', 'location_based', 'purpose_specific', 'data_minimization']
    },
    description: String,
    value: mongoose.Schema.Types.Mixed
  }],
  notifications: {
    email: {
      type: Boolean,
      default: true
    },
    sms: {
      type: Boolean,
      default: false
    },
    frequency: {
      type: String,
      enum: ['immediate', 'daily', 'weekly', 'monthly'],
      default: 'immediate'
    }
  },
  dataRetention: {
    period: {
      type: Number, // in days
      default: 365
    },
    deleteAfter: {
      type: Boolean,
      default: true
    }
  },
  thirdPartySharing: {
    allowed: {
      type: Boolean,
      default: false
    },
    partners: [{
      name: String,
      purpose: String,
      approvedAt: Date
    }]
  },
  auditTrail: [{
    action: {
      type: String,
      enum: ['requested', 'approved', 'denied', 'modified', 'revoked', 'renewed', 'expired']
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'auditTrail.performerModel'
    },
    performerModel: {
      type: String,
      enum: ['User', 'Organization']
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    reason: String,
    metadata: mongoose.Schema.Types.Mixed
  }],
  accessCount: {
    type: Number,
    default: 0
  },
  lastAccessedAt: {
    type: Date
  },
  metadata: {
    ipAddress: String,
    userAgent: String,
    location: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
permissionSchema.index({ userId: 1, organizationId: 1 });
permissionSchema.index({ status: 1, expiresAt: 1 });
permissionSchema.index({ createdAt: -1 });
permissionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Virtual for checking if permission is active
permissionSchema.virtual('isActive').get(function() {
  return this.status === 'approved' && this.expiresAt > new Date();
});

// Virtual for checking if permission is expired
permissionSchema.virtual('isExpired').get(function() {
  return this.expiresAt <= new Date();
});

// Virtual for days until expiry
permissionSchema.virtual('daysUntilExpiry').get(function() {
  const now = new Date();
  const expiry = new Date(this.expiresAt);
  const diff = expiry - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Pre-save middleware to auto-expire permissions
permissionSchema.pre('save', function(next) {
  if (this.expiresAt <= new Date() && this.status === 'approved') {
    this.status = 'expired';
  }
  next();
});

// Method to approve permission
permissionSchema.methods.approve = function(userId) {
  this.status = 'approved';
  this.respondedAt = new Date();
  this.grantedAt = new Date();
  this.auditTrail.push({
    action: 'approved',
    performedBy: userId,
    performerModel: 'User',
    timestamp: new Date()
  });
  return this.save();
};

// Method to deny permission
permissionSchema.methods.deny = function(userId, reason) {
  this.status = 'denied';
  this.respondedAt = new Date();
  this.auditTrail.push({
    action: 'denied',
    performedBy: userId,
    performerModel: 'User',
    timestamp: new Date(),
    reason
  });
  return this.save();
};

// Method to revoke permission
permissionSchema.methods.revoke = function(userId, reason) {
  this.status = 'revoked';
  this.revokedAt = new Date();
  this.auditTrail.push({
    action: 'revoked',
    performedBy: userId,
    performerModel: 'User',
    timestamp: new Date(),
    reason
  });
  return this.save();
};

// Method to renew permission
permissionSchema.methods.renew = function(newExpiryDate, userId) {
  this.expiresAt = newExpiryDate;
  this.status = 'approved';
  this.auditTrail.push({
    action: 'renewed',
    performedBy: userId,
    performerModel: 'User',
    timestamp: new Date(),
    metadata: { newExpiryDate }
  });
  return this.save();
};

// Method to increment access count
permissionSchema.methods.recordAccess = function() {
  this.accessCount += 1;
  this.lastAccessedAt = new Date();
  return this.save({ validateBeforeSave: false });
};

// Static method to find active permissions
permissionSchema.statics.findActive = function(userId) {
  return this.find({
    userId,
    status: 'approved',
    expiresAt: { $gt: new Date() }
  }).populate('organizationId', 'organizationName email logo');
};

// Static method to find expiring soon
permissionSchema.statics.findExpiringSoon = function(userId, days = 7) {
  const now = new Date();
  const futureDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  
  return this.find({
    userId,
    status: 'approved',
    expiresAt: { $gt: now, $lt: futureDate }
  }).populate('organizationId', 'organizationName email');
};

const Permission = mongoose.model('Permission', permissionSchema);

module.exports = Permission;