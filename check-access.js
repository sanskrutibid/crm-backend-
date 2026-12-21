require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  const email = (process.argv[2] || '').toLowerCase().trim();
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL);
  const db = mongoose.connection.db;
  const u = await db.collection('users').findOne({ email });
  console.log('USER:', u ? { email: u.email, role: u.role, isActive: u.isActive } : 'not found');
  if (u) {
    const r = await db.collection('roles').findOne({ name: u.role });
    console.log('ROLE doc:', r ? r.name : 'NOT FOUND for role "' + u.role + '"');
    if (r) {
      console.log('accessPerms count:', (r.accessPerms || []).length);
      console.log((r.accessPerms || []).slice(0, 12));
    }
  }
  const all = await db.collection('roles').find({}).project({ name: 1 }).toArray();
  console.log('All role names:', all.map(x => JSON.stringify(x.name)));
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
