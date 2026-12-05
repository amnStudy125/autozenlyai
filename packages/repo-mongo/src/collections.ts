import type { ProjectStatus, Storyboard } from '@autozenly/core';
import type { ObjectId } from 'mongodb';

export const COLLECTIONS = {
  users: 'users',
  projects: 'projects',
  projectVersions: 'project_versions',
  chatMessages: 'chat_messages',
  runs: 'runs',
  jobs: 'jobs',
  assets: 'assets',
  renders: 'renders',
  waitlist: 'waitlist',
  usageDaily: 'usage_daily',
  creditLedger: 'credit_ledger',
} as const;

export type ProjectInputDoc = {
  mode: 'topic' | 'notes' | 'brainstorm';
  topic?: string | null;
  notes?: string | null;
};

export type ProjectDoc = {
  _id: ObjectId;
  userId: ObjectId;
  title: string;
  status: ProjectStatus;
  input: ProjectInputDoc;
  storyboard?: Storyboard | null;
  version: number;
  activeRunId?: ObjectId | null;
  currentRenderId?: ObjectId | null;
  thumbnailKey?: string | null;
  durationSec?: number | null;
  /** Project folder name under projects/ for runs made on this computer (local mode). */
  localSlug?: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type ProjectVersionDoc = {
  _id: ObjectId;
  projectId: ObjectId;
  version: number;
  label: string;
  storyboard: Storyboard;
  createdAt: Date;
};

export type JobType =
  | 'plan'
  | 'voice'
  | 'timing'
  | 'images'
  | 'compose'
  | 'render'
  | 'publish'
  | 'ideas'
  | 'caption'
  | 'maintenance';

export type JobStateStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export type JobDoc = {
  _id: ObjectId;
  runId: ObjectId;
  projectId: ObjectId;
  userId: ObjectId;
  type: JobType;
  sceneId?: string | null;
  inputHash: string;
  status: JobStateStatus;
  attempt: number;
  maxAttempts: number;
  lease?: { owner: string; until: Date } | null;
  progress: number;
  /** What the step needs, e.g. { slug, live } for a local video run. */
  payload?: Record<string, unknown> | null;
  result?: Record<string, unknown> | null;
  error?: { code: string; message: string; retryable: boolean } | null;
  queuedAt: Date;
  startedAt?: Date | null;
  finishedAt?: Date | null;
};

export type AssetKind = 'audio' | 'timing' | 'image' | 'thumbnail';

export type AssetDoc = {
  _id: ObjectId;
  userId: ObjectId;
  projectId: ObjectId;
  kind: AssetKind;
  sceneId?: string | null;
  inputHash: string;
  storageKey: string;
  bytes: number;
  durationMs?: number | null;
  meta?: Record<string, unknown> | null;
  refCount: number;
  createdAt: Date;
  lastUsedAt: Date;
};

export type WaitlistDoc = {
  _id: ObjectId;
  email: string;
  source: string;
  createdAt: Date;
};
