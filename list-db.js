const fs = require('fs');
const mongoose = require('mongoose');
(async () => {
  const uri = fs.readFileSync('.env', 'utf8').match(/^[^#\n]*?(mongodb(\+srv)?:\/\/[^\s"']+)/m)[1];
  await mongoose.connect(uri);
  const client = mongoose.connection.getClient();
  const { databases } = await client.db().admin().listDatabases();
  for (const d of databases) {
    const cols = await client.db(d.name).listCollections().toArray();
    for (const c of cols) {
      if (!/project|opportunit/i.test(c.name)) continue;
      console.log(d.name, c.name, await client.db(d.name).collection(c.name).countDocuments());
    }
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
