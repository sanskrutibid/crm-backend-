require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

(async () => {
  const [email, password, collection = 'users'] = process.argv.slice(2);
  if (!email || !password) throw new Error('Email aur password do');

  const uri = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL;
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  console.log('DB:', db.databaseName);
  console.log('Collections:', (await db.listCollections().toArray()).map(c => c.name));

  const col = db.collection(collection);
  const sample = await col.findOne({});
  console.log('Existing fields:', sample ? Object.keys(sample) : 'collection khali hai');

  await col.updateOne(
    { email: email.toLowerCase() },
    {
      $set: { password: await bcrypt.hash(password, 10), updatedAt: new Date() },
      $setOnInsert: { name: 'Yash', isActive: true, createdAt: new Date() },
    },
    { upsert: true },
  );
  console.log('Saved:', email, 'in', collection);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
