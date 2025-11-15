// File Path: mydata-ng-backend/src/utils/seedTestUser.js
// Location: src/utils folder

const mongoose = require('mongoose');
const User = require('../models/User');
const Organization = require('../models/Organization');
require('dotenv').config();

const testUsers = [
  {
    firstName: 'Test',
    lastName: 'User',
    email: 'danielomini32@gmail.com',
    phone: '+2349077383579',
    password: 'Test1234!',
    role: 'user',
    isEmailVerified: true,
    isPhoneVerified: true,
    isActive: true
  },
  {
    firstName: 'Admin',
    lastName: 'User',
    email: 'admin@test.com',
    phone: '+2348012345679',
    password: 'Admin1234!',
    role: 'admin',
    isEmailVerified: true,
    isPhoneVerified: true,
    isActive: true
  }
];

const testOrganization = {
  organizationName: 'Test Organization',
  email: 'org@test.com',
  phone: '+2348012345680',
  password: 'Org1234!',
  verificationStatus: 'verified',
  isActive: true
};

async function seedTestUsers() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ MongoDB Connected');

    // Clear existing test users
    await User.deleteMany({ email: { $in: ['danielomini32@gmail.com', 'admin@test.com'] } });
    await Organization.deleteMany({ email: 'org@test.com' });
    console.log('🗑️  Cleared existing test users');

    // Create test users
    for (const userData of testUsers) {
      const user = await User.create(userData);
      console.log(`✅ Created test user: ${user.email}`);
    }

    // Create test organization
    const org = await Organization.create(testOrganization);
    console.log(`✅ Created test organization: ${org.email}`);

    console.log('\n' + '═'.repeat(50));
    console.log('🎉 TEST USERS CREATED SUCCESSFULLY!');
    console.log('═'.repeat(50));
    console.log('\n📝 Test Credentials:\n');
    
    console.log('1️⃣  Regular User:');
    console.log('   Email: danielomini32@gmail.com');
    console.log('   Password: Test1234!');
    console.log('   Role: user\n');
    
    console.log('2️⃣  Admin User:');
    console.log('   Email: admin@test.com');
    console.log('   Password: Admin1234!');
    console.log('   Role: admin\n');
    
    console.log('3️⃣  Organization:');
    console.log('   Email: org@test.com');
    console.log('   Password: Org1234!');
    console.log('   Role: organization\n');
    
    console.log('═'.repeat(50));

    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding test users:', error);
    process.exit(1);
  }
}

seedTestUsers();