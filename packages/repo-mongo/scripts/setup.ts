import { closeMongo, connectMongo } from '../src/client';
import { ensureSchema } from '../src/schema';

/**
 * Creates the collections and indexes in the database named by MONGODB_URI / MONGODB_DB.
 * Safe to run again. Never prints the connection string.
 */
async function main() {
  if (!process.env.MONGODB_URI?.trim()) {
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017';
    console.log('[db] MONGODB_URI not set, using the local Docker database');
  }
  const { db } = await connectMongo();
  await db.command({ ping: 1 });
  await ensureSchema(db);
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  console.log(`[db] connected to "${db.databaseName}"; schema ready (${names.length} collections)`);
  await closeMongo();
}

main().catch(async (err) => {
  console.error(`[db] setup failed: ${err instanceof Error ? err.message : String(err)}`);
  console.error('[db] Is the database running? Try: pnpm db:up');
  await closeMongo().catch(() => {});
  process.exit(1);
});
