require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const User = require('./models/User');

const seedAdmin = async () => {
  const name = (process.env.ADMIN_NAME || 'Initial Admin').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in environment variables.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  try {
    await connectDB();

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === 'Admin') {
        console.log(`Admin account already exists for ${email}.`);
      } else {
        console.error(`A non-Admin account already exists with email ${email}. Aborting.`);
        process.exit(1);
      }
    } else {
      await User.create({
        name,
        email,
        password,
        role: 'Admin',
      });
      console.log(`Initial Admin account created for ${email}.`);
    }
  } catch (err) {
    console.error('Error seeding admin:', err.message);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
};

seedAdmin();
