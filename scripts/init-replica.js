const host = process.env.REPLICA_HOST;
if (!host) throw new Error("REPLICA_HOST is required");

try {
  rs.status();
} catch (error) {
  if (error.code !== 94) throw error;
  const result = rs.initiate({ _id: "rs0", members: [{ _id: 0, host }] });
  if (result.ok !== 1) throw new Error("Replica set initialization failed");
}

for (let attempt = 0; attempt < 60 && !db.hello().isWritablePrimary; attempt += 1) sleep(1000);
if (!db.hello().isWritablePrimary) throw new Error("MongoDB did not elect a primary");
print(`Replica set is ready at ${host}`);
