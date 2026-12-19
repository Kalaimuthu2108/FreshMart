require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./models/Product');
const products = require('./products-seed.json');

async function seed() {
  if (!process.env.MONGODB_URI) throw new Error('Add MONGODB_URI to .env first.');
  await mongoose.connect(process.env.MONGODB_URI);
  for (const product of products) {
    // Insert missing category products and keep existing products unchanged.
    await Product.updateOne({ name: product.name, category: product.category }, { $setOnInsert: product }, { upsert: true });
  }
  console.log('Checked ' + products.length + ' products.');
}

seed().catch(error => {
  console.error('Seed failed:', error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());