import { lstat, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { z } from 'zod';
import { files, readCatalog } from '../Source/App/config/content/catalog';
import { levelFile, readIndex, readLevel } from '../Source/App/config/content/levels';

const body = z.object({
  level: z.object({ id: z.number().int().safe().positive() }).passthrough(),
  overwrite: z.boolean().optional(),
}).strict();
const limit = 256 * 1024;
const failure = (status: number, message: string, path = '$') => ({ status, message, path });

async function exists(file: string, directory = false) {
  try {
    const stat = await lstat(file);
    if (directory ? !stat.isDirectory() : !stat.isFile()) throw failure(400, 'Unsafe destination');
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

async function json(path: string) {
  return JSON.parse(await readFile(path, 'utf8'));
}

export function createWriter(assets: string, move = rename) {
  let queue = Promise.resolve();
  async function save(data: unknown) {
    const parsed = body.safeParse(data);
    if (!parsed.success) throw failure(400, parsed.error.issues[0].message, '$.' + parsed.error.issues[0].path.join('.'));
    const { level, overwrite } = parsed.data;
    const { id } = level;
    const catalog = readCatalog({
      game: await json(join(assets, files.game)), skills: await json(join(assets, files.skills)),
      effects: await json(join(assets, files.effects)),
    });
    if (!catalog.ok) throw { status: 422, ...catalog.issues[0] };
    const checked = readLevel(level, catalog.value, id);
    if (!checked.ok) throw { status: 422, ...checked.issues[0] };
    const dir = join(assets, 'levels');
    await exists(assets, true);
    await exists(dir, true);
    const filename = levelFile(id);
    const target = join(assets, filename);
    const index = join(assets, files.index);
    await exists(index);
    const raw = await json(index);
    const manifest = readIndex(Array.isArray(raw) ? [...new Set(raw)] : raw);
    if (!manifest.ok) throw { status: 422, ...manifest.issues[0] };
    const indexed = manifest.value.includes(id);
    const present = await exists(target);
    const content = JSON.stringify(checked.value, null, 2) + '\n';
    const repair = !indexed && present && (await readFile(target, 'utf8')) === content;
    if ((present || indexed) && !overwrite && !repair) throw failure(409, 'Confirm overwrite', '$.id');
    const ids = [...new Set([...manifest.value, id])].sort((a, b) => a - b);
    const staged: string[] = [];
    async function stage(value: string) {
      const file = join(dir, '.' + randomUUID() + '.tmp');
      staged.push(file);
      await writeFile(file, value, { flag: 'wx' });
      return file;
    }
    try {
      const next = repair ? undefined : await stage(content);
      const list = JSON.stringify(ids) === JSON.stringify(raw) ? undefined : await stage(JSON.stringify(ids) + '\n');
      if (next) await move(next, target);
      if (list) {
        try { await move(list, index); }
        catch { throw { ...failure(500, 'Level saved. Retry to update index.'), partial: true }; }
      }
      return { id, filename };
    } finally {
      await Promise.allSettled(staged.map(file => unlink(file)));
    }
  }
  return (data: unknown) => {
    const result = queue.then(() => save(data));
    queue = result.then(() => {}, () => {});
    return result;
  };
}

export async function receive(req: IncomingMessage) {
  if (req.method !== 'POST') throw failure(405, 'POST required');
  const { origin, host } = req.headers;
  const ip = req.socket.remoteAddress;
  if (!ip || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip) ||
    !host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
    (origin !== 'http://' + host && origin !== 'https://' + host)) throw failure(403, 'Local origin required');
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw failure(415, 'JSON required');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) { req.resume(); throw failure(413, 'Request too large'); }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw failure(400, 'Malformed JSON'); }
}

function respond(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

export function saveLevelPlugin(): Plugin {
  return {
    name: 'local-level-save',
    configureServer(server) {
      const assets = server.config.publicDir;
      const write = createWriter(assets);
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0];
        // Level writes are ignored by the watcher. Serve new IDs without Vite's startup file list.
        if (req.method === 'GET' && path && /^\/levels\/(index|level_[1-9]\d*)\.json$/.test(path)) {
          try {
            await exists(join(assets, 'levels'), true);
            const file = join(assets, path);
            await exists(file);
            respond(res, 200, await json(file));
          } catch { respond(res, 404, failure(404, 'Level unavailable')); }
          return;
        }
        if (path !== '/api/save-level') return next();
        try { respond(res, 200, await write(await receive(req))); }
        catch (error) {
          const issue = error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
            ? error : failure(500, 'Cannot save level. Check files and permissions.');
          respond(res, issue.status, issue);
        }
      });
    },
  };
}
