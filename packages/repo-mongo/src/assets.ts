import { type Collection, type Db, ObjectId } from 'mongodb';
import { type AssetDoc, type AssetKind, COLLECTIONS } from './collections';

export class MongoAssetsRepo {
  private readonly col: Collection<AssetDoc>;

  constructor(db: Db) {
    this.col = db.collection<AssetDoc>(COLLECTIONS.assets);
  }

  async findByHash(userId: ObjectId, kind: AssetKind, inputHash: string): Promise<AssetDoc | null> {
    return this.col.findOne({ userId, kind, inputHash });
  }

  async upsert(input: {
    userId: ObjectId;
    projectId: ObjectId;
    kind: AssetKind;
    sceneId?: string | null;
    inputHash: string;
    storageKey: string;
    bytes: number;
    durationMs?: number | null;
    meta?: Record<string, unknown> | null;
    now?: Date;
  }): Promise<AssetDoc> {
    const now = input.now ?? new Date();
    const doc = await this.col.findOneAndUpdate(
      { userId: input.userId, kind: input.kind, inputHash: input.inputHash },
      {
        $set: {
          storageKey: input.storageKey,
          bytes: input.bytes,
          durationMs: input.durationMs ?? null,
          meta: input.meta ?? null,
          lastUsedAt: now,
        },
        $setOnInsert: {
          _id: new ObjectId(),
          projectId: input.projectId,
          sceneId: input.sceneId ?? null,
          refCount: 1,
          createdAt: now,
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (!doc) throw new Error('Failed to upsert asset document.');
    return doc;
  }

  async touch(assetId: ObjectId, now = new Date()): Promise<void> {
    await this.col.updateOne({ _id: assetId }, { $set: { lastUsedAt: now } });
  }
}
