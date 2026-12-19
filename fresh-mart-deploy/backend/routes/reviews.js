const express = require('express');
const Review = require('../models/Review');
const router = express.Router();

router.post('/', async (req, res) => {
  try {
    const { name, comment, rating } = req.body;
    res.status(201).json(await Review.create({ name, comment, rating }));
  } catch (error) {
    res.status(400).json({ message: 'Could not save review. Check the fields and rating.' });
  }
});

router.get('/', async (req, res) => {
  try {
    res.json(await Review.find());
  } catch (error) {
    res.status(500).json({ message: 'Could not fetch reviews.' });
  }
});

module.exports = router;