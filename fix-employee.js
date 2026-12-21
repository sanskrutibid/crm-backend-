require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  const [email, first, last, designation, role] = process.argv.slice(2);
  if (!email || !first) { console.log('Usage: node fix-employee.js <email> <First> <Last> <Designation> <Role>'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL);
  const db = mongoose.connection.db;
  const e = email.toLowerCase().trim();
  const set = { firstName: first, lastName: last || '' };
  if (designation) set.designation = designation;
  const r1 = await db.collection('employees').updateOne({ $or: [{ officialEmail: e }, { personalEmail: e }] }, { $set: set });
  const u = { firstName: first, lastName: last || '' };
  if (role) u.role = role;
  const r2 = await db.collection('users').updateOne({ email: e }, { $set: u });
  console.log('employee updated:', r1.modifiedCount, '| user updated:', r2.modifiedCount);
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
