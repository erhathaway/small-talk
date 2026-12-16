// A checkout owns its cluster and private Unix socket. Even two copies of
// Small Talk running at once can use the same socket filename without a TCP
// port, shared passwords or a connection to a developer's system database.
import { resolve } from "node:path";

export const directory = resolve(".postgres");
const server =
  "postgres://small_talk@" + encodeURIComponent(directory) + ":5432";
export const localUrl = server + "/small_talk?sslmode=disable";
export const maintenanceUrl = server + "/postgres?sslmode=disable";
