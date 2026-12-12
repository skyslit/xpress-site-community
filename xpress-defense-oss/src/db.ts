import { MongoClient } from "mongodb";

let client: MongoClient | null = null;

export const getClient = async () => {
  const MONGO_URI = process.env.MONGO_URI as string;
  if (!MONGO_URI) throw new Error("Please define the MONGO_URI environment variable");

  if (!client) {
    client = new MongoClient(MONGO_URI);
    await client.connect();
  }

  return client;
};

export const closeDb = async () => {
  if (!client) {
    return;
  }

  const current = client;
  client = null;
  await current.close();
};

export const getDb = async () => {
  const client = await getClient();
  return client.db();
};