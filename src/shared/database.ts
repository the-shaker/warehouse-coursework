import { MongoClient, MongoServerError } from "mongodb";

export async function openDatabase(name: string) {
  const client = new MongoClient(
    process.env.MONGO_URL ?? "mongodb://mongo:27017/?replicaSet=rs0",
    { serverSelectionTimeoutMS: 5_000, timeoutMS: 6_000 },
  );
  await client.connect();
  return { client, db: client.db(name) };
}

export function duplicateKey(error: unknown) {
  return error instanceof MongoServerError && error.code === 11000;
}
