const express = require('express');
const crypto = require('crypto');
const User = require('../models/User');
const Product = require('../models/Product');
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
// Signed-in users keep their cart in MongoDB.
function cartForWebsite(user) {
  return (user.cart || []).filter(item => item.product).map(item => {
    const product = item.product;
    return {
      productId: product._id,
      name: product.name,
      price: 'Price : ₹' + product.price + (item.unit ? ' / ' + item.unit : ''),
      image: product.image || '',
      quantity: item.quantity
    };
  });
}

router.get('/cart', async (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ message: 'Please log in again.' });
  try {
    const user = await User.findById(userId).select('cart').populate('cart.product', 'name price image');
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    res.json(cartForWebsite(user));
  } catch (error) {
    res.status(500).json({ message: 'Could not load cart.' });
  }
});

router.post('/cart', async (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ message: 'Please log in again.' });
  try {
    const items = req.body.items;
    if (!Array.isArray(items) || items.length > 100) {
      return res.status(400).json({ message: 'Invalid cart.' });
    }
    const cart = [];
    const seen = new Set();
    const units = ['', 'kg', 'dozen', 'litre', 'cup', 'pack', 'piece', 'packet'];
    for (const item of items) {
      if (!item || typeof item.product !== 'string' || !/^[a-f0-9]{24}$/i.test(item.product) ||
          !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999 ||
          seen.has(item.product) || !await Product.exists({ _id: item.product })) {
        return res.status(400).json({ message: 'Invalid cart item.' });
      }
      seen.add(item.product);
      const unit = String(item.unit || '').toLowerCase();
      cart.push({ product: item.product, quantity: item.quantity, unit: units.includes(unit) ? unit : '' });
    }
    const user = await User.findByIdAndUpdate(userId, { cart: cart }, { new: true })
      .select('cart').populate('cart.product', 'name price image');
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    res.json(cartForWebsite(user));
  } catch (error) {
    res.status(400).json({ message: 'Could not save cart.' });
  }
});
// Read and save the budget for the signed-in user.
router.get('/budget', async (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ message: 'Please log in again.' });
  try {
    const user = await User.findById(userId).select('shoppingBudget');
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    res.json({ budget: user.shoppingBudget ?? null });
  } catch (error) {
    res.status(500).json({ message: 'Could not load budget.' });
  }
});

router.post('/budget', async (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ message: 'Please log in again.' });
  const budget = req.body?.budget;
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget < 0.01) {
    return res.status(400).json({ message: 'Enter a positive budget.' });
  }
  try {
    const user = await User.findByIdAndUpdate(userId, { shoppingBudget: budget },
      { new: true, runValidators: true }).select('shoppingBudget');
    if (!user) return res.status(401).json({ message: 'Please log in again.' });
    res.json({ budget: user.shoppingBudget });
  } catch (error) {
    res.status(400).json({ message: 'Could not save budget.' });
  }
});

module.exports = router;
