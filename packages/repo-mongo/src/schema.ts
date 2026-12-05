import type { CreateCollectionOptions, Db, IndexSpecification } from 'mongodb';
import { COLLECTIONS } from './collections';

const PROJECT_VALIDATOR: CreateCollectionOptions['validator'] = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['userId', 'title', 'status', 'input', 'version', 'createdAt', 'updatedAt'],
    properties: {
      userId: { bsonType: 'objectId' },
      title: { bsonType: 'string', maxLength: 100 },
      status: {
        enum: [
          'draft',
          'planning',
          'voicing',
          'timing',
          'imaging',
          'composing',
          'rendering',
          'ready',
          'outdated',
          'failed',
        ],
      },
      version: { bsonType: ['int', 'long', 'double'], minimum: 1 },
      input: {
        bsonType: 'object',
        required: ['mode'],
        properties: {
          mode: { enum: ['topic', 'notes', 'brainstorm'] },
          topic: { bsonType: ['string', 'null'], maxLength: 200 },
          notes: { bsonType: ['string', 'null'], maxLength: 8000 },
        },
      },
      deletedAt: { bsonType: ['date', 'null'] },
    },
  },
};

const WAITLIST_VALIDATOR: CreateCollectionOptions['validator'] = {
  $jsonSchema: {
    bsonType: 'object',
    required: ['email', 'source', 'createdAt'],
    properties: {
      email: { bsonType: 'string', maxLength: 254 },
      source: { bsonType: 'string', maxLength: 60 },
      createdAt: { bsonType: 'date' },
    },
  },
};

const VALIDATED_COLLECTIONS: { name: string; validator: CreateCollectionOptions['validator'] }[] = [
  { name: COLLECTIONS.projects, validator: PROJECT_VALIDATOR },
  { name: COLLECTIONS.waitlist, validator: WAITLIST_VALIDATOR },
];

type IndexDef = {
  collection: string;
  spec: IndexSpecification;
  options?: { unique?: boolean; sparse?: boolean; expireAfterSeconds?: number; name?: string };
};

export const SCHEMA_INDEXES: readonly IndexDef[] = [
  { collection: COLLECTIONS.users, spec: { email: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.waitlist, spec: { email: 1 }, options: { unique: true } },

  { collection: COLLECTIONS.projects, spec: { userId: 1, deletedAt: 1, updatedAt: -1 } },
  { collection: COLLECTIONS.projects, spec: { userId: 1, status: 1, updatedAt: -1 } },
  { collection: COLLECTIONS.projects, spec: { userId: 1, title: 'text' } },
  { collection: COLLECTIONS.projects, spec: { localSlug: 1 }, options: { sparse: true } },

  {
    collection: COLLECTIONS.projectVersions,
    spec: { projectId: 1, version: -1 },
    options: { unique: true },
  },
  { collection: COLLECTIONS.chatMessages, spec: { projectId: 1, createdAt: 1 } },

  { collection: COLLECTIONS.runs, spec: { projectId: 1, startedAt: -1 } },
  { collection: COLLECTIONS.runs, spec: { status: 1, startedAt: 1 } },

  { collection: COLLECTIONS.jobs, spec: { runId: 1, type: 1, sceneId: 1 } },
  { collection: COLLECTIONS.jobs, spec: { status: 1, 'lease.until': 1 } },
  { collection: COLLECTIONS.jobs, spec: { status: 1, queuedAt: 1 } },
  { collection: COLLECTIONS.jobs, spec: { 'payload.slug': 1, queuedAt: -1 } },
  { collection: COLLECTIONS.jobs, spec: { type: 1, inputHash: 1, status: 1 } },
  {
    collection: COLLECTIONS.jobs,
    spec: { finishedAt: 1 },
    options: { expireAfterSeconds: 60 * 60 * 24 * 30 },
  },

  {
    collection: COLLECTIONS.assets,
    spec: { userId: 1, kind: 1, inputHash: 1 },
    options: { unique: true },
  },
  { collection: COLLECTIONS.assets, spec: { refCount: 1, lastUsedAt: 1 } },

  { collection: COLLECTIONS.renders, spec: { projectId: 1, createdAt: -1 } },
  { collection: COLLECTIONS.usageDaily, spec: { userId: 1, date: 1 }, options: { unique: true } },
  { collection: COLLECTIONS.creditLedger, spec: { userId: 1, createdAt: -1 } },
];

/**
 * Idempotently creates validated collections and ensures all indexes from SYSTEM_DESIGN.md exist.
 */
export async function ensureSchema(db: Db): Promise<void> {
  const existing = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name),
  );

  for (const { name, validator } of VALIDATED_COLLECTIONS) {
    if (!existing.has(name)) {
      await db.createCollection(name, { validator, validationLevel: 'moderate' });
    } else {
      await db.command({ collMod: name, validator, validationLevel: 'moderate' });
    }
  }

  for (const idx of SCHEMA_INDEXES) {
    await db.collection(idx.collection).createIndex(idx.spec, idx.options);
  }
}
