import { type Db, MongoClient, type MongoClientOptions } from 'mongodb';

const g = globalThis as unknown as {
  __azMongo?: { client: MongoClient; uri: string };
};

const DEFAULT_OPTS: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 0,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 10_000,
  retryWrites: true,
};

/**
 * Connects to MongoDB Atlas (reusing a cached client across serverless/Cloud Run invocations).
 */
export async function connectMongo(
  uri = process.env.MONGODB_URI,
  dbName = process.env.MONGODB_DB ?? 'autozenly',
  opts?: MongoClientOptions,
): Promise<{ client: MongoClient; db: Db }> {
  if (!uri?.trim()) {
    throw new Error('MONGODB_URI is required to connect to MongoDB Atlas.');
  }
  if (g.__azMongo && g.__azMongo.uri === uri) {
    return { client: g.__azMongo.client, db: g.__azMongo.client.db(dbName) };
  }
  const client = new MongoClient(uri, { ...DEFAULT_OPTS, ...opts });
  await client.connect();
  g.__azMongo = { client, uri };
  return { client, db: client.db(dbName) };
}

export async function closeMongo(): Promise<void> {
  if (!g.__azMongo) return;
  const { client } = g.__azMongo;
  g.__azMongo = undefined;
  await client.close();
}
