// File: backend/models/Policy.js
// Database schema for privacy policies and AI analysis

const mongoose = require('mongoose');

const PolicySchema = new mongoose.Schema({
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true,
    index: true
  },
  organizationName: {
    type: String,
    required: true
  },
  policyText: {
    type: String,
    required: true
  },
  policyHash: {
    type: String,
    required: true,
    index: true // For caching
  },
  analysis: {
    complianceScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true
    },
    ndprCompliance: {
      dataCollectionTransparency: {
        score: Number,
        status: {
          type: String,
          enum: ['compliant', 'partially_compliant', 'non_compliant']
        },
        findings: String,
        recommendation: String
      },
      purposeLimitation: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      consentRequirements: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      dataRetentionPeriod: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      thirdPartySharing: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      userRights: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      securityMeasures: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      breachNotification: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      dataPortability: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      },
      contactInformation: {
        score: Number,
        status: String,
        findings: String,
        recommendation: String
      }
    },
    plainLanguageSummary: {
      whatDataCollected: [String],
      whyTheyNeedIt: String,
      howLongTheyKeepIt: String,
      whoElseSeesIt: [String],
      yourRights: [String]
    },
    riskFlags: [{
      severity: {
        type: String,
        enum: ['high', 'medium', 'low']
      },
      issue: String,
      ndprArticle: String
    }],
    strengths: [String],
    overallAssessment: String,
    translatedSummary: String
  },
  language: {
    type: String,
    enum: ['en', 'yo', 'ig', 'ha', 'pidgin'],
    default: 'en'
  },
  analyzedAt: {
    type: Date,
    default: Date.now
  },
  isPublic: {
    type: Boolean,
    default: false // Organizations can choose to make analysis public
  },
  version: {
    type: Number,
    default: 1
  }
}, {
  timestamps: true
});

// Index for efficient queries
PolicySchema.index({ organizationId: 1, createdAt: -1 });
PolicySchema.index({ 'analysis.complianceScore': 1 });

// Virtual for privacy rating badge
PolicySchema.virtual('privacyBadge').get(function() {
  const score = this.analysis.complianceScore;
  if (score >= 85) return { color: 'green', label: 'Excellent' };
  if (score >= 70) return { color: 'yellow', label: 'Acceptable' };
  return { color: 'red', label: 'Poor' };
});

module.exports = mongoose.model('Policy', PolicySchema);


// ==========================================
// File: backend/models/AccessLog.js
// Tracks when organizations access user data
// ==========================================

const AccessLogSchema = new mongoose.Schema({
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
  consentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Consent',
    required: true
  },
  dataFieldsAccessed: [{
    type: String
  }],
  purpose: String,
  accessType: {
    type: String,
    enum: ['read', 'update', 'delete', 'export'],
    default: 'read'
  },
  ipAddress: String,
  userAgent: String,
  location: {
    country: String,
    city: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  accessedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  anomalyFlags: [{
    type: {
      type: String,
      enum: ['frequency', 'scope', 'unauthorized_sharing', 'timing', 'location']
    },
    severity: String,
    description: String
  }],
  wasAnomalous: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Compound index for efficient user-org queries
AccessLogSchema.index({ userId: 1, organizationId: 1, accessedAt: -1 });

// TTL index - automatically delete logs older than 2 years (NDPR compliance)
AccessLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 63072000 }); // 2 years

module.exports = mongoose.model('AccessLog', AccessLogSchema);


// ==========================================
// File: backend/models/Organization.js
// Organization profile with AI metrics
// ==========================================

const OrganizationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  industry: {
    type: String,
    enum: ['fintech', 'banking', 'healthcare', 'ecommerce', 'telecom', 'education', 'government', 'other'],
    required: true
  },
  plan: {
    type: String,
    enum: ['starter', 'professional', 'enterprise'],
    default: 'starter'
  },
  currentPolicyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Policy'
  },
  metrics: {
    avgDailyAccess: {
      type: Number,
      default: 0
    },
    typicalDataFields: [String],
    totalConsents: {
      type: Number,
      default: 0
    },
    activeConsents: {
      type: Number,
      default: 0
    },
    consentApprovalRate: {
      type: Number,
      default: 0 // Percentage
    },
    lastComplianceScore: {
      type: Number,
      default: 0
    }
  },
  authorizedThirdParties: [{
    name: String,
    purpose: String,
    addedAt: Date
  }],
  apiKey: {
    type: String,
    unique: true
  },
  sdkVersion: String,
  isActive: {
    type: Boolean,
    default: true
  },
  ndprCertified: {
    type: Boolean,
    default: false
  },
  certificationDate: Date
}, {
  timestamps: true
});

// Generate unique API key on creation
OrganizationSchema.pre('save', function(next) {
  if (!this.apiKey) {
    this.apiKey = 'mydata_' + require('crypto').randomBytes(32).toString('hex');
  }
  next();
});

module.exports = mongoose.model('Organization', OrganizationSchema);


// ==========================================
// File: backend/models/Consent.js
// User consent records
// ==========================================

const ConsentSchema = new mongoose.Schema({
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
  dataFields: [{
    fieldName: String,
    approved: Boolean,
    purpose: String
  }],
  purpose: String,
  consentType: {
    type: String,
    enum: ['one_time', 'duration_limited', 'ongoing', 'purpose_limited'],
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'expired', 'revoked', 'pending'],
    default: 'active',
    index: true
  },
  grantedAt: {
    type: Date,
    default: Date.now
  },
  expiresAt: {
    type: Date,
    index: true
  },
  revokedAt: Date,
  aiSummary: {
    type: String // Plain language summary generated by AI
  },
  language: {
    type: String,
    default: 'en'
  },
  accessToken: {
    type: String,
    unique: true
  },
  accessCount: {
    type: Number,
    default: 0
  },
  lastAccessedAt: Date
}, {
  timestamps: true
});

// Generate secure access token
ConsentSchema.pre('save', function(next) {
  if (!this.accessToken) {
    this.accessToken = 'token_' + require('crypto').randomBytes(32).toString('hex');
  }
  next();
});

// Compound index for efficient queries
ConsentSchema.index({ userId: 1, organizationId: 1, status: 1 });

module.exports = mongoose.model('Consent', ConsentSchema);


// ==========================================
// File: backend/models/AnomalyAlert.js
// AI-detected anomalies
// ==========================================

const AnomalyAlertSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  },
  anomalyScore: {
    type: Number,
    min: 0,
    max: 100,
    required: true
  },
  alerts: [{
    severity: {
      type: String,
      enum: ['high', 'medium', 'low']
    },
    type: {
      type: String,
      enum: ['frequency', 'scope', 'unauthorized_sharing', 'timing']
    },
    description: String,
    recommendation: String
  }],
  summary: String,
  detectedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  userNotified: {
    type: Boolean,
    default: false
  },
  notifiedAt: Date,
  userAcknowledged: {
    type: Boolean,
    default: false
  },
  acknowledgedAt: Date,
  actionTaken: String,
  relatedAccessLogs: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AccessLog'
  }]
}, {
  timestamps: true
});

// Index for unread alerts
AnomalyAlertSchema.index({ userId: 1, userNotified: 1, detectedAt: -1 });

module.exports = mongoose.model('AnomalyAlert', AnomalyAlertSchema);