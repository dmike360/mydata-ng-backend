// File Path: mydata-ng-backend/src/models/Organization.js
// Location: src/models folder

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const organizationSchema = new mongoose.Schema({
  organizationName: {
    type: String,
    required: [true, 'Organization name is required'],
    trim: true,
    maxlength: [100, 'Organization name cannot exceed 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: [8, 'Password must be at least 8 characters'],
    select: false
  },
  registrationNumber: {
    type: String,
    trim: true
  },
  address: {
    street: String,
    city: String,
    state: String,
    country: String,
    postalCode: String
  },
  website: {
    type: String,
    trim: true
  },
  logo: {
    type: String,
    default: null
  },
  contactPerson: {
    name: String,
    email: String,
    phone: String,
    position: String
  },
  verificationStatus: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending'
  },
  verificationDocuments: [{
    type: String,
    url: String,
    uploadedAt: Date
  }],
  lastLogin: {
    date: Date,
    ip: String,
    device: String,
    location: String
  },
  permissions: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Permission'
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  isDeleted: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Indexes
organizationSchema.index({ email: 1 });
organizationSchema.index({ organizationName: 1 });

// Hash password before saving
organizationSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password
organizationSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Update last login
organizationSchema.methods.updateLastLogin = function(loginData) {
  this.lastLogin = {
    date: new Date(),
    ip: loginData.ip || 'Unknown',
    device: loginData.device || 'Unknown',
    location: loginData.location || 'Unknown'
  };
  return this.save({ validateBeforeSave: false });
};

const Organization = mongoose.model('Organization', organizationSchema);

module.exports = Organization;