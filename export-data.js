const fs = require('fs');
const mongoose = require('mongoose');

(async () => {
  const match = fs.readFileSync('.env', 'utf8').match(/^[^#\n]*?(mongodb(\+srv)?:\/\/[^\s"']+)/m);
  if (!match) throw new Error('.env mein MongoDB URL nahi mila');
  await mongoose.connect(match[1]);
  const db = mongoose.connection.db;
  console.log('Database:', db.databaseName);
  for (const { name } of await db.listCollections().toArray()) {
    if (!/project|opportunit/i.test(name)) continue;
    const rows = await db.collection(name).find().toArray();
    fs.writeFileSync(name + '-data.json', JSON.stringify(rows, null, 2));
    console.log(name, '=', rows.length, 'records');
  }
  await mongoose.disconnect();
  console.log('Done');
})().catch((e) => { console.error(e.message); process.exit(1); });
