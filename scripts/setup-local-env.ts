/**
 * bun run env:setup creates the root .env.local from .env.example.
 * No service calls or credentials are needed to start the seeded workspace.
 */
import { readFile, writeFile } from "node:fs/promises";

const template = await readFile(new URL("../.env.example", import.meta.url));
const destination = new URL("../.env.local", import.meta.url);

try {
  // Exclusive creation protects existing keys even if two setups run at once.
  await writeFile(destination, template, { flag: "wx", mode: 0o600 });
  console.log(
    "Created .env.local. Add AI_GATEWAY_API_KEY for live PDF extraction.",
  );
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  console.log("Keeping existing .env.local.");
}
