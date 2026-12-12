import type { Db } from './db.ts';

export const MAX_ATTEMPTS = 5;

/**
 * Requeue a batch of failed webhook jobs in ONE transaction.
 * Several workers call this at the same time during webhook bursts, with overlapping ids.
 * Each job must be requeued exactly once and its attempts counter raised by one.
 * Jobs that reached MAX_ATTEMPTS stay failed.
 *
 * Returns the ids that this call requeued.
 */
export async function retryFailedJobs(db: Db, ids: number[]): Promise<number[]> {
  // TODO: implement the batch retry (see TASK.md)
  throw new Error('not implemented');
}
