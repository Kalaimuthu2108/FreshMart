const express = require('express');
const crypto = require('crypto');
const User = require('../models/User');
const Order = require('../models/Order');
const { startSession, getUserId, endSession } = require('../session');
const router = express.Router();

// Store a salted password hash instead of the original password.
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Name, email and password are required.' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const user = await User.create({ name, email, password: salt + ':' + hashPassword(password, salt) });
    res.status(201).json({ id: user._id, name: user.name, email: user.email });
  } catch (error) {
    res.status(400).json({ message: error.code === 11000 ? 'Email already registered.' : 'Could not register user.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) return res.status(401).json({ message: 'Invalid email or password.' });
    const [salt, hash] = user.password.split(':');
    if (!salt || !hash || !crypto.timingSafeEqual(Buffer.from(hashPassword(password, salt), 'hex'), Buffer.from(hash, 'hex'))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    startSession(res, user._id);
    res.json({ id: user._id, name: user.name, email: user.email, message: 'Login successful.' });
  } catch (error) {
    res.status(500).json({ message: 'Could not log in.' });
  }
});

router.get('/me', async (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ message: 'Please log in.' });
  try {
    const user = await User.findById(userId).select('name email');
    if (!user) return res.status(401).json({ message: 'Please log in.' });
    const orders = await Order.find({ user: userId }).sort({ createdAt: -1 })
      .select('_id phone address city pincode');
    const latest = orders[0];
    const address = latest
      ? [latest.address, latest.city, latest.pincode].filter(Boolean).join(', ')
      : '';
    res.json({
      name: user.name, email: user.email,
      phone: latest ? latest.phone : '', address,
      orders: orders.map(order => ({ id: order._id }))
    });
  } catch (error) {
    res.status(500).json({ message: 'Could not load profile.' });
  }
});

router.post('/logout', (req, res) => {
  endSession(req, res);
  res.json({ message: 'Logged out.' });
});
module.exports = router;