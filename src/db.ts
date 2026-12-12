// A tiny in-memory stand-in for PostgreSQL row locks, so the demo runs without a database.
// One transaction is one connection: its statements run one after another.
// A lock is held until the transaction ends. A wait cycle raises SQLSTATE 40P01.

export type Job = { id: number; status: 'failed' | 'queued' | 'done'; attempts: number };

export class DbError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export interface Tx {
  /** SELECT ... FOR UPDATE: waits until the row is free. */
  selectForUpdate(id: number): Promise<Job | undefined>;
  /** SELECT ... FOR UPDATE SKIP LOCKED: returns undefined if another transaction holds the row. */
  selectForUpdateSkipLocked(id: number): Promise<Job | undefined>;
  update(id: number, patch: Partial<Omit<Job, 'id'>>): Promise<void>;
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

export class Db {
  private rows = new Map<number, Job>();
  private owner = new Map<number, symbol>();
  private waitingFor = new Map<symbol, number>();
  private queue = new Map<number, Array<{ tx: symbol; grant: () => void }>>();

  constructor(jobs: Job[]) {
    for (const job of jobs) this.rows.set(job.id, { ...job });
  }

  get(id: number): Job | undefined {
    const job = this.rows.get(id);
    return job && { ...job };
  }

  async transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    const me = Symbol('tx');
    const held = new Set<number>();
    const staged = new Map<number, Job>();
    let chain: Promise<unknown> = Promise.resolve();
    let aborted: Error | undefined;

    const statement = <R>(run: () => Promise<R>): Promise<R> => {
      const next = chain.then(async () => {
        if (aborted) throw aborted;
        await tick();
        try {
          return await run();
        } catch (error) {
          aborted = error as Error;
          this.release(held, me);
          throw error;
        }
      });
      chain = next.catch(() => undefined);
      return next;
    };

    const read = (id: number) => {
      const job = staged.get(id) ?? this.rows.get(id);
      return job && { ...job };
    };

    const tx: Tx = {
      selectForUpdate: (id) =>
        statement(async () => {
          await this.lock(id, me);
          held.add(id);
          return read(id);
        }),
      selectForUpdateSkipLocked: (id) =>
        statement(async () => {
          const holder = this.owner.get(id);
          if (holder && holder !== me) return undefined;
          this.owner.set(id, me);
          held.add(id);
          return read(id);
        }),
      update: (id, patch) =>
        statement(async () => {
          if (this.owner.get(id) !== me) throw new DbError('55000', `row ${id} is not locked`);
          staged.set(id, { ...read(id)!, ...patch });
        }),
    };

    try {
      const result = await work(tx);
      await chain;
      if (aborted) throw aborted;
      for (const [id, job] of staged) this.rows.set(id, job);
      return result;
    } finally {
      this.release(held, me);
    }
  }

  private lock(id: number, me: symbol): Promise<void> {
    const holder = this.owner.get(id);
    if (!holder || holder === me) {
      this.owner.set(id, me);
      return Promise.resolve();
    }
    let next: symbol | undefined = holder;
    while (next) {
      if (next === me) return Promise.reject(new DbError('40P01', 'deadlock detected'));
      const row: number | undefined = this.waitingFor.get(next);
      next = row === undefined ? undefined : this.owner.get(row);
    }
    this.waitingFor.set(me, id);
    return new Promise((grant) => {
      const waiters = this.queue.get(id) ?? [];
      waiters.push({ tx: me, grant });
      this.queue.set(id, waiters);
    });
  }

  private release(held: Set<number>, me: symbol): void {
    for (const id of held) {
      if (this.owner.get(id) !== me) continue;
      this.owner.delete(id);
      const waiter = this.queue.get(id)?.shift();
      if (waiter) {
        this.waitingFor.delete(waiter.tx);
        this.owner.set(id, waiter.tx);
        waiter.grant();
      }
    }
    held.clear();
  }
}
