import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolderMusicLibrary } from '../src/music-folder';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function lib() {
  const dir = mkdtempSync(join(tmpdir(), 'az-music-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'calm'));
  writeFileSync(join(dir, 'calm', 'b-track.mp3'), 'b');
  writeFileSync(join(dir, 'calm', 'A Track.WAV'), 'a');
  writeFileSync(join(dir, 'calm', 'notes.txt'), 'x');
  writeFileSync(join(dir, 'calm', '.DS_Store'), 'x');
  writeFileSync(join(dir, 'secret.mp3'), 's');
  return new FolderMusicLibrary(dir);
}

describe('FolderMusicLibrary', () => {
  it('lists audio files in the mood folder, sorted, and skips everything else', async () => {
    const tracks = await lib().list('calm');
    expect(tracks).toEqual([
      { id: 'calm/A Track.WAV', mood: 'calm', title: 'A Track', format: 'wav', bytes: 1 },
      { id: 'calm/b-track.mp3', mood: 'calm', title: 'b-track', format: 'mp3', bytes: 1 },
    ]);
  });

  it('treats a missing mood folder or library as empty', async () => {
    expect(await lib().list('upbeat')).toEqual([]);
    expect(await new FolderMusicLibrary('/nonexistent/az-music').list('calm')).toEqual([]);
  });

  it('reads a track and refuses paths outside the library', async () => {
    const l = lib();
    expect(new TextDecoder().decode(await l.read('calm/b-track.mp3'))).toBe('b');
    await expect(l.read('../secret.mp3')).rejects.toThrow(/outside/);
    expect(await l.list('../calm')).toEqual([]);
  });
});
