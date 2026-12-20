require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL);
  const list = await mongoose.connection.db.collection('employees').find({}).toArray();
  console.log('Total employees:', list.length);
  for (const { password, ...e } of list) {
    if (JSON.stringify(e).toLowerCase().includes('rahul'))
      console.log({ fields: Object.keys(e), firstName: e.firstName, email: e.email, officialEmail: e.officialEmail, status: e.status, hasPassword: !!password });
  }
  await mongoose.disconnect();
})();
