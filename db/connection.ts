import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { z } from "zod";

export function connect(url: string | undefined) {
  const sql = postgres(z.url().parse(url), {
    prepare: false,
    max: 4,
    idle_timeout: 20,
    connect_timeout: 8,
  });
  return drizzle(sql);
}
export type Database = ReturnType<typeof connect>;

// SDK steps run outside SvelteKit. Resolve their connection in the worker
// process so a connection string never enters a durable workflow payload.
let worker: Database | undefined;
export function workerDatabase() {
  return (worker ??= connect(process.env.DATABASE_URL));
}
