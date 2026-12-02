import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidPassword } from '../utils/password.js';

const router = express.Router();

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const isValidEmail = (email) =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

router.post('/register', async (req, res, next) => {
  try {
    const { firstName, lastName = '', email, password, phone = '', address = {} } = req.body;
    if (typeof firstName !== 'string' || !firstName.trim() || !isValidEmail(email) || !password) {
      return res.status(400).json({ success: false, message: 'First name, email and password are required.' });
    }
    if (typeof lastName !== 'string' || typeof phone !== 'string' ||
      !address || typeof address !== 'object' || Array.isArray(address)) {
      return res.status(400).json({ success: false, message: 'Profile fields have an invalid format.' });
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 12 characters and no more than 72 bytes.' });
    }
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists.' });
    }
    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.toLowerCase().trim(),
      password,
      phone: phone.trim(),
      address,
      role: 'customer'
    });
    const token = signToken(user);
    res.status(201).json({
      success: true,
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!isValidEmail(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    const token = signToken(user);
    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (
      typeof currentPassword !== 'string' ||
      Buffer.byteLength(currentPassword, 'utf8') > 72 ||
      !isValidPassword(newPassword)
    ) {
      return res.status(400).json({ success: false, message: 'Use your current password and a new password of at least 12 characters and no more than 72 bytes.' });
    }

    const user = await User.findById(req.user._id);
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated.' });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const { firstName, lastName, phone, address } = req.body;
    const updates = {};
    if (firstName !== undefined) {
      if (typeof firstName !== 'string' || !firstName.trim()) {
        return res.status(400).json({ success: false, message: 'First name is required.' });
      }
      updates.firstName = firstName.trim();
    }
    if (lastName !== undefined) {
      if (typeof lastName !== 'string') return res.status(400).json({ success: false, message: 'Last name must be text.' });
      updates.lastName = lastName.trim();
    }
    if (phone !== undefined) {
      if (typeof phone !== 'string') return res.status(400).json({ success: false, message: 'Phone must be text.' });
      updates.phone = phone.trim();
    }
    if (address !== undefined) {
      const addressFields = ['line1', 'line2', 'town', 'county', 'postcode', 'country'];
      if (!address || typeof address !== 'object' || Array.isArray(address)) {
        return res.status(400).json({ success: false, message: 'Address must be an object.' });
      }
      for (const field of addressFields) {
        if (address[field] === undefined) continue;
        if (typeof address[field] !== 'string') {
          return res.status(400).json({ success: false, message: `Address ${field} must be text.` });
        }
        updates[`address.${field}`] = address[field].trim();
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No profile fields were provided.' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, {
      new: true,
      runValidators: true
    }).select('-password');
    if (!user) return res.status(404).json({ success: false, message: 'Account not found.' });
    res.json({
      success: true,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        address: user.address,
        role: user.role
      }
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, user: req.user });
});

export default router;
