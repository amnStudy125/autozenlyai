import { type ProjectStatus, Storyboard } from '@autozenly/core';
import { type Collection, type Db, ObjectId } from 'mongodb';
import {
  COLLECTIONS,
  type ProjectDoc,
  type ProjectInputDoc,
  type ProjectVersionDoc,
} from './collections';

const MAX_VERSIONS = 20;

export class MongoProjectsRepo {
  private readonly col: Collection<ProjectDoc>;
  private readonly versions: Collection<ProjectVersionDoc>;

  constructor(db: Db) {
    this.col = db.collection<ProjectDoc>(COLLECTIONS.projects);
    this.versions = db.collection<ProjectVersionDoc>(COLLECTIONS.projectVersions);
  }

  async create(input: {
    userId: ObjectId;
    title: string;
    input: ProjectInputDoc;
    storyboard?: Storyboard | null;
    /** Earlier versions to keep (oldest first); defaults to the storyboard as version 1. */
    versions?: { version: number; label: string; storyboard: Storyboard; at?: Date }[];
    localSlug?: string | null;
    now?: Date;
  }): Promise<ProjectDoc> {
    const now = input.now ?? new Date();
    const parsedStoryboard = input.storyboard ? Storyboard.parse(input.storyboard) : null;
    const doc: ProjectDoc = {
      _id: new ObjectId(),
      userId: input.userId,
      title: input.title.trim().slice(0, 100),
      status: 'draft',
      input: input.input,
      storyboard: parsedStoryboard,
      version: 1,
      activeRunId: null,
      currentRenderId: null,
      thumbnailKey: null,
      durationSec: null,
      localSlug: input.localSlug ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.col.insertOne(doc);
    // One entry per version number (the last wins), newest 20 kept.
    const byVersion = new Map<number, NonNullable<typeof input.versions>[number]>();
    for (const v of input.versions ?? []) byVersion.set(Math.max(1, Math.floor(v.version)), v);
    const history = [...byVersion.values()].slice(-MAX_VERSIONS);
    if (history.length > 0) {
      doc.version = Math.max(...history.map((v) => Math.max(1, Math.floor(v.version))));
      await this.col.updateOne({ _id: doc._id }, { $set: { version: doc.version } });
      await this.versions.insertMany(
        history.map((v) => ({
          _id: new ObjectId(),
          projectId: doc._id,
          version: Math.max(1, Math.floor(v.version)),
          label: v.label.trim().slice(0, 300) || `v${v.version}`,
          storyboard: Storyboard.parse(v.storyboard),
          createdAt: v.at ?? now,
        })),
      );
    } else if (parsedStoryboard) {
      await this.versions.insertOne({
        _id: new ObjectId(),
        projectId: doc._id,
        version: 1,
        label: 'Initial storyboard',
        storyboard: parsedStoryboard,
        createdAt: now,
      });
    }
    return doc;
  }

  async getById(projectId: ObjectId, userId?: ObjectId): Promise<ProjectDoc | null> {
    return this.col.findOne({
      _id: projectId,
      ...(userId ? { userId } : {}),
      deletedAt: null,
    });
  }

  async getByLocalSlug(localSlug: string): Promise<ProjectDoc | null> {
    return this.col.findOne({ localSlug, deletedAt: null });
  }

  async listByUser(
    userId: ObjectId,
    opts?: { status?: ProjectStatus; limit?: number },
  ): Promise<ProjectDoc[]> {
    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    return this.col
      .find({
        userId,
        deletedAt: null,
        ...(opts?.status ? { status: opts.status } : {}),
      })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .toArray();
  }

  /** Updates storyboard, bumps version atomically, saves snapshot, and trims beyond last 20. */
  async updateStoryboard(
    projectId: ObjectId,
    userId: ObjectId,
    storyboard: Storyboard,
    label: string,
    now = new Date(),
  ): Promise<ProjectDoc | null> {
    const parsed = Storyboard.parse(storyboard);
    const updated = await this.col.findOneAndUpdate(
      { _id: projectId, userId, deletedAt: null },
      {
        $set: {
          title: parsed.title.trim().slice(0, 100),
          storyboard: parsed,
          updatedAt: now,
        },
        $inc: { version: 1 },
      },
      { returnDocument: 'after' },
    );
    if (!updated) return null;

    await this.versions.insertOne({
      _id: new ObjectId(),
      projectId,
      version: updated.version,
      label: label.trim().slice(0, 300) || `v${updated.version}`,
      storyboard: parsed,
      createdAt: now,
    });

    const cutoff = updated.version - MAX_VERSIONS;
    if (cutoff > 0) {
      await this.versions.deleteMany({ projectId, version: { $lte: cutoff } });
    }
    return updated;
  }

  async listVersions(projectId: ObjectId): Promise<ProjectVersionDoc[]> {
    return this.versions.find({ projectId }).sort({ version: -1 }).limit(MAX_VERSIONS).toArray();
  }

  async setStatus(
    projectId: ObjectId,
    status: ProjectStatus,
    extra?: {
      activeRunId?: ObjectId | null;
      currentRenderId?: ObjectId | null;
      durationSec?: number | null;
    },
    now = new Date(),
  ): Promise<void> {
    await this.col.updateOne(
      { _id: projectId, deletedAt: null },
      { $set: { status, ...extra, updatedAt: now } },
    );
  }

  async softDelete(projectId: ObjectId, userId: ObjectId, now = new Date()): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: projectId, userId, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
    );
    return res.modifiedCount > 0;
  }
}
