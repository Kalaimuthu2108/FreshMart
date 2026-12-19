const express = require('express');
const Order = require('../models/Order');
const Product = require('../models/Product');
const { getUserId } = require('../session');
const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const { customerName, email, address, phone, city, pincode, paymentMethod, items } = req.body;
    if (!Array.isArray(items) || items.length === 0 ||
        items.some(item => !item || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      return res.status(400).json({ message: 'Add at least one item with a positive whole quantity.' });
    }
    for (const item of items) {
      if (!item.product || !await Product.exists({ _id: item.product })) {
        return res.status(400).json({ message: 'Product not found.' });
      }
    }
    const order = await Order.create({ user: getUserId(req) || undefined, customerName, email, address, phone, city, pincode, paymentMethod, items });
    res.status(201).json(order);
  } catch (error) {
    res.status(400).json({ message: 'Could not save order. Check the fields.' });
  }
});

// Show only the status for an order ID.
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).select('status');
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    res.json({ status: order.status });
  } catch (error) {
    res.status(400).json({ message: 'Invalid order ID.' });
  }
});

module.exports = router;