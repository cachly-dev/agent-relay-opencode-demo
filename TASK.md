# Task: batch retry for failed webhook jobs

Implement `retryFailedJobs` in `src/worker.ts`.

Done means:

1. `npm test` is green.
2. `npm run typecheck` is green.

The database in `src/db.ts` is a small stand-in for PostgreSQL row locks. Do not change it or the tests.
