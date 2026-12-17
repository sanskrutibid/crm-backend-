require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  const password = process.argv[2];
  if (!password) throw new Error('Password do');
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL);
  const col = mongoose.connection.db.collection('employees');
  const email = 'rahul@vaultstone.in';
  await col.updateOne(
    { email },
    {
      $set: { password, officialEmail: email, status: 'Active', updatedAt: new Date() },
      $setOnInsert: { firstName: 'Rahul', lastName: 'Test', employeeId: 'EMP-TEST-01', createdAt: new Date() },
    },
    { upsert: true },
  );
  console.log('Rahul saved. Total employees:', await col.countDocuments());
  await mongoose.disconnect();
})().catch(e => { console.error(e.message); process.exit(1); });
