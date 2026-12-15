import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { createWriter, receive } from './saveLevel';

let root: string;
const path = (file: string) => join(root, 'levels', file);
const read = async (file: string) => JSON.parse(await readFile(path(file), 'utf8'));
const level = { id: 2, participants: 2, points: 5, root: 'strike', nodes: [{ id: 'strike', x: 0, y: 0 }], edges: [], opponents: [['strike']] };

describe('local project saves', () => {
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'editor-save-'));
    await cp('Assets/configs', join(root, 'configs'), { recursive: true });
    await mkdir(path(''));
    await writeFile(path('index.json'), '[10,1,1]');
  });
  afterEach(async () => { await rm(root, { recursive: true }); });

  it('serializes competing writes and confirms replacements', async () => {
    const save = createWriter(root);
    await Promise.all([save({ level }), save({ level: { ...level, id: 3 } })]);
    expect(await read('index.json')).toEqual([1, 2, 3, 10]);
    await expect(save({ level })).rejects.toMatchObject({ status: 409 });
    await save({ level: { ...level, points: 6 }, overwrite: true });
    expect(await read('level_2.json')).toMatchObject({ points: 6 });
  });

  it('repairs identical content after an interrupted index rename', async () => {
    const broken = createWriter(root, async (from, to) => {
      if (to === path('index.json')) throw new Error('interrupted');
      await rename(from, to);
    });
    await expect(broken({ level })).rejects.toMatchObject({ partial: true });
    expect((await readdir(path(''))).sort()).toEqual(['index.json', 'level_2.json']);
    const save = createWriter(root);
    await expect(save({ level: { ...level, points: 7 } })).rejects.toMatchObject({ status: 409 });
    await expect(save({ level })).resolves.toEqual({ id: 2, filename: 'levels/level_2.json' });
    expect(await read('index.json')).toEqual([1, 2, 10]);
  });

  it('rejects invalid files, paths and builds before writing', async () => {
    const save = createWriter(root);
    for (const data of [{ level, path: 'bad' }, { level: { ...level, filename: 'bad' } },
      { level: { ...level, id: 0 } }, { level: { ...level, opponents: [[]] } }]) {
      await expect(save(data)).rejects.toHaveProperty('path');
    }
    expect(await readdir(path(''))).toEqual(['index.json']);
    await symlink(path('index.json'), path('level_2.json'));
    await expect(save({ level, overwrite: true })).rejects.toMatchObject({ status: 400 });
    expect(await read('index.json')).toEqual([10, 1, 1]);
  });
});

it('checks method, local origin, peer, media type, JSON and size', async () => {
  const headers = { host: 'localhost:5173', origin: 'http://localhost:5173', 'content-type': 'application/json' };
  const request = (data: string, extra = {}) => receive(Object.assign(Readable.from([Buffer.from(data)]), {
    method: 'POST', headers, socket: { remoteAddress: '::1' }, ...extra,
  }) as unknown as IncomingMessage);
  expect(await request('{}')).toEqual({});
  await expect(request('{}', { method: 'GET' })).rejects.toMatchObject({ status: 405 });
  await expect(request('{}', { headers: { ...headers, origin: 'https://other.invalid' } })).rejects.toMatchObject({ status: 403 });
  await expect(request('{}', { socket: { remoteAddress: '192.168.1.1' } })).rejects.toMatchObject({ status: 403 });
  await expect(request('{}', { headers: { ...headers, 'content-type': 'text/plain' } })).rejects.toMatchObject({ status: 415 });
  await expect(request('{')).rejects.toMatchObject({ status: 400 });
  await expect(request(' '.repeat(262145))).rejects.toMatchObject({ status: 413 });
});
