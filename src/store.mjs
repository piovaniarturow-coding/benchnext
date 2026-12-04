import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const ttl = 12 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');
export function compare(a, b) {
  return timingSafeEqual(Buffer.from(digest(a), 'hex'), Buffer.from(digest(b), 'hex'));
}
export function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export function verifyPassword(password, hash) {
  return compare(passwordHash(password, hash.split(':')[0]), hash);
}

export function openStore(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const keyPath = join(directory, 'vault.key');
  try { writeFileSync(keyPath, randomBytes(32), { mode: 0o600, flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const key = readFileSync(keyPath);
  if (key.length !== 32) throw new Error('Invalid vault key');
  const db = new DatabaseSync(join(directory, 'bench.sqlite'));
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
  `);
  const query = sql => db.prepare(sql);
  const findWorkspace = query('SELECT payload FROM workspace WHERE id=1');
  const findBatch = query('SELECT payload, revision, updated FROM batches WHERE id=?');
  const batchData = row => row && ({ ...JSON.parse(row.payload), revision: row.revision, updated: row.updated });
  return {
    workspace: () => JSON.parse(findWorkspace.get()?.payload ?? 'null'),
    setup: value => query('INSERT OR IGNORE INTO workspace VALUES (1, ?)').run(JSON.stringify(value)).changes === 1,
    saveWorkspace: value => query('UPDATE workspace SET payload=? WHERE id=1').run(JSON.stringify(value)),
    list: () => query('SELECT payload, revision, updated FROM batches ORDER BY updated DESC, id').all().map(batchData),
    batch: id => batchData(findBatch.get(id)),
    create: value => query('INSERT INTO batches VALUES (?, ?, 1, ?)').run(value.id, JSON.stringify(value), Date.now()),
    update: (value, revision) => query('UPDATE batches SET payload=?, revision=revision+1, updated=? WHERE id=? AND revision=?')
      .run(JSON.stringify(value), Date.now(), value.id, revision).changes === 1,
    remove: (id, revision) => query('DELETE FROM batches WHERE id=? AND revision=?').run(id, revision).changes === 1,
    session() {
      const token = randomBytes(32).toString('base64url');
      query('DELETE FROM sessions WHERE expires<=?').run(Date.now());
      query('INSERT INTO sessions VALUES (?, ?)').run(digest(token), Date.now() + ttl);
      return token;
    },
    authenticated: token => !!token && !!query('SELECT 1 FROM sessions WHERE hash=? AND expires>?').get(digest(token), Date.now()),
    signOut: token => query('DELETE FROM sessions WHERE hash=?').run(digest(token)),
    clearOtherSessions: token => query('DELETE FROM sessions WHERE hash<>?').run(digest(token)),
    encrypt(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const payload = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), payload]).toString('base64url');
    },
    decrypt(value) {
      const buffer = Buffer.from(value, 'base64url');
      const cipher = createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12));
      cipher.setAuthTag(buffer.subarray(12, 28));
      return Buffer.concat([cipher.update(buffer.subarray(28)), cipher.final()]).toString('utf8');
    },
    close: () => db.close()
  };
}
