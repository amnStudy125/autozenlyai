import type { Repo } from '@autozenly/core';
import type { Db } from 'mongodb';
import { MongoAssetsRepo } from './assets';
import { MongoJobsRepo } from './jobs';
import { MongoProjectsRepo } from './projects';
import { ensureSchema } from './schema';
import { MongoWaitlistRepo } from './waitlist';

export * from './assets';
export * from './client';
export * from './collections';
export * from './jobs';
export * from './projects';
export * from './schema';
export * from './waitlist';

export interface MongoRepo extends Repo {
  projects: MongoProjectsRepo;
  jobs: MongoJobsRepo;
  assets: MongoAssetsRepo;
  waitlist: MongoWaitlistRepo;
  ensureSchema: () => Promise<void>;
}

export function createMongoRepo(db: Db): MongoRepo {
  return {
    projects: new MongoProjectsRepo(db),
    jobs: new MongoJobsRepo(db),
    assets: new MongoAssetsRepo(db),
    waitlist: new MongoWaitlistRepo(db),
    ensureSchema: () => ensureSchema(db),
  };
}
export type { Db } from 'mongodb';
export { ObjectId } from 'mongodb';
