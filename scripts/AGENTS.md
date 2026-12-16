# Scripts

- Register commands in the root `package.json` and resolve repository paths relative to the script.
- Keep fixture downloads repeatable. Check existing files before fetching and verify new bytes before writing.
- Return a nonzero exit status on failure and identify the affected sample. Keep downloader tests offline.
- Run database maintenance against the direct Neon connection. Keep seeding idempotent and reject mismatched synthetic account IDs. Copy only introspected TypeScript files into `generated/`.
