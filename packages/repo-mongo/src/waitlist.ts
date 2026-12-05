import { type Collection, type Db, ObjectId } from 'mongodb';
import { COLLECTIONS, type WaitlistDoc } from './collections';

export class MongoWaitlistRepo {
  private readonly col: Collection<WaitlistDoc>;

  constructor(db: Db) {
    this.col = db.collection<WaitlistDoc>(COLLECTIONS.waitlist);
  }

  async add(
    rawEmail: string,
    source = 'homepage',
    now = new Date(),
  ): Promise<{ email: string; alreadyJoined: boolean }> {
    const email = rawEmail.trim().toLowerCase();
    const existing = await this.col.findOne({ email });
    if (existing) {
      return { email, alreadyJoined: true };
    }
    try {
      await this.col.insertOne({
        _id: new ObjectId(),
        email,
        source: source.trim().slice(0, 60) || 'homepage',
        createdAt: now,
      });
      return { email, alreadyJoined: false };
    } catch (err) {
      // Handle race on the unique email index cleanly.
      if (typeof err === 'object' && err !== null && 'code' in err && err.code === 11000) {
        return { email, alreadyJoined: true };
      }
      throw err;
    }
  }

  async count(): Promise<number> {
    return this.col.countDocuments();
  }
}
