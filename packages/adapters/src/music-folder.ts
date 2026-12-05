import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import type { AudioFormat, MusicLibrary, MusicTrack } from '@autozenly/core';

const FORMATS: Record<string, AudioFormat> = {
  '.mp3': 'mp3',
  '.m4a': 'm4a',
  '.wav': 'wav',
  '.ogg': 'ogg',
};

/**
 * Background tracks in a local folder, one sub-folder per mood:
 * music-library/calm/*.mp3, music-library/upbeat/*.mp3, and so on.
 * A missing folder is an empty library.
 */
export class FolderMusicLibrary implements MusicLibrary {
  readonly id: string;
  private readonly root: string;

  constructor(dir: string) {
    this.root = resolve(dir);
    this.id = `folder:${this.root}`;
  }

  async list(mood: string): Promise<MusicTrack[]> {
    if (!/^[a-z]+$/.test(mood)) return [];
    let names: string[];
    try {
      names = await readdir(join(this.root, mood));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    const files = names
      .filter((n) => !n.startsWith('.') && FORMATS[extname(n).toLowerCase()])
      .sort();
    return Promise.all(
      files.map(async (n) => ({
        id: `${mood}/${n}`,
        mood,
        title: n.slice(0, -extname(n).length),
        format: FORMATS[extname(n).toLowerCase()] as AudioFormat,
        bytes: (await stat(join(this.root, mood, n))).size,
      })),
    );
  }

  async read(trackId: string): Promise<Uint8Array> {
    const p = resolve(join(this.root, trackId));
    if (!p.startsWith(this.root + sep)) throw new Error(`track outside the library: ${trackId}`);
    return new Uint8Array(await readFile(p));
  }
}
