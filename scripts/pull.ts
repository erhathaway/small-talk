import { copyFile } from "node:fs/promises";

// Drizzle emits migration artifacts alongside the types. Only publish the types.
const result = Bun.spawnSync(["drizzle-kit", "pull"], {
  stdout: "inherit",
  stderr: "inherit",
});
if (!result.success) process.exit(1);
for (const name of ["schema.ts", "relations.ts"]) {
  await copyFile(
    new URL("../.cache/introspection/" + name, import.meta.url),
    new URL("../generated/" + name, import.meta.url),
  );
}
