require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  const email = (process.argv[2] || '').toLowerCase().trim();
  if (!email) { console.log('Usage: node check-login.js <email>'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL);
  const db = mongoose.connection.db;

  const emps = await db.collection('employees').find({
    $or: [{ officialEmail: email }, { personalEmail: email }, { email }],
  }).toArray();
  console.log('\n=== EMPLOYEE record(s) for', email, '===');
  if (!emps.length) console.log('  none found');
  emps.forEach(e => console.log({
    employeeId: e.employeeId, firstName: e.firstName, lastName: e.lastName,
    officialEmail: e.officialEmail, personalEmail: e.personalEmail,
    designation: e.designation, status: e.status, hasPassword: !!e.password,
  }));

  const users = await db.collection('users').find({ email }).toArray();
  console.log('\n=== USER (login account) for', email, '===');
  if (!users.length) console.log('  none found');
  users.forEach(u => console.log({
    id: String(u._id), email: u.email, firstName: u.firstName, lastName: u.lastName,
    role: u.role, isActive: u.isActive,
  }));

  const sk = await db.collection('users').find({ firstName: /sanskruti/i }).toArray();
  console.log('\n=== All USER accounts named "sanskruti" ===');
  sk.forEach(u => console.log({ id: String(u._id), email: u.email, firstName: u.firstName, lastName: u.lastName, role: u.role }));

  const skE = await db.collection('employees').find({ firstName: /sanskruti/i }).toArray();
  console.log('\n=== All EMPLOYEE records named "sanskruti" ===');
  skE.forEach(e => console.log({ employeeId: e.employeeId, firstName: e.firstName, lastName: e.lastName, officialEmail: e.officialEmail, personalEmail: e.personalEmail, designation: e.designation }));

  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
