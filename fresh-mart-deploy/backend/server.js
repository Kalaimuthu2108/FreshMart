require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const app = express();
const onRender = process.env.RENDER === 'true';

app.use(express.json({ limit: '16kb' }));

// Keep sample product creation local. Render reads the seeded products.
if (onRender) {
  app.use('/api/products', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ message: 'Product changes are disabled on this demo.' });
    }
    next();
  });
  // A small shared limit for write requests in this classroom demo.
  let writes = 0;
  setInterval(() => { writes = 0; }, 60000).unref();
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' && ++writes > 60) {
      return res.status(429).json({ message: 'Please try again in a minute.' });
    }
    next();
  });
}
app.use('/api/users', require('./routes/users'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/reviews', require('./routes/reviews'));
app.get('/api', (req, res) => res.json({ message: 'Fresh Mart API is running' }));
app.use(express.static(path.join(__dirname, '..', 'frontend')));

if (!process.env.MONGODB_URI) {
  console.error('Add MONGODB_URI to your environment.');
  process.exitCode = 1;
} else {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
      console.log('Connected to MongoDB');
      const port = process.env.PORT || 5001;
      app.listen(port, onRender ? '0.0.0.0' : '127.0.0.1', () => {
        console.log('Fresh Mart started on port ' + port);
      });
    })
    .catch(error => {
      console.error('MongoDB connection failed:', error.message);
      process.exitCode = 1;
    });
}