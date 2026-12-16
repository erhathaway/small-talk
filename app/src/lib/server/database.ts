import { DATABASE_URL } from "$app/env/private";
import { connect, type Database } from "../../../../db/connection";

let pool: Database | undefined;
export function database() {
  return (pool ??= connect(DATABASE_URL));
}
