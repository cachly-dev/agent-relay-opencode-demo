import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Db, type Job } from '../src/db.ts';
import { MAX_ATTEMPTS, retryFailedJobs } from '../src/worker.ts';

const failed = (id: number, attempts = 1): Job => ({ id, status: 'failed', attempts });

test('requeues every failed job once', async () => {
  const db = new Db([failed(1), failed(2), failed(3)]);
  const done = await retryFailedJobs(db, [1, 2, 3]);
  assert.deepEqual([...done].sort((a, b) => a - b), [1, 2, 3]);
  assert.deepEqual(db.get(2), { id: 2, status: 'queued', attempts: 2 });
});

test('leaves exhausted and finished jobs alone', async () => {
  const db = new Db([failed(1, MAX_ATTEMPTS), { id: 2, status: 'done', attempts: 1 }]);
  assert.deepEqual(await retryFailedJobs(db, [1, 2]), []);
  assert.equal(db.get(1)?.status, 'failed');
});

test('survives a webhook burst: two workers, overlapping batches', async () => {
  const db = new Db([failed(1), failed(2), failed(3), failed(4)]);
  const [a, b] = await Promise.all([retryFailedJobs(db, [1, 2, 3, 4]), retryFailedJobs(db, [4, 3, 2, 1])]);
  assert.deepEqual([...a, ...b].sort((x, y) => x - y), [1, 2, 3, 4]);
  for (const id of [1, 2, 3, 4]) assert.deepEqual(db.get(id), { id, status: 'queued', attempts: 2 });
});
