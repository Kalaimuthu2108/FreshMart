const express = require('express');
const Product = require('../models/Product');
const router = express.Router();

router.get('/', async (req, res) => {
  try {
    res.json(await Product.find());
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch products.' });
  }
});

// For adding sample products during local development.
router.post('/', async (req, res) => {
  try {
    const { name, category, price, image } = req.body;
    res.status(201).json(await Product.create({ name, category, price, image }));
  } catch (error) {
    res.status(400).json({ message: 'Could not save product. Check the fields.' });
  }
});

module.exports = router;