import { MongoClient } from "mongodb";

let client: MongoClient;

export const getClient = () => {
  const MONGO_URI = process.env.MONGO_URI as string;
  if (!MONGO_URI) throw new Error("Please define the MONGO_URI environment variable");

  if (!client) {
    client = new MongoClient(MONGO_URI);
  }

  return client;
};

export const getDb = () => {
  const client = getClient();
  return client.db();
};