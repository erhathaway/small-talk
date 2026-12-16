import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv } from "vite";

import { workflowPlugin } from "workflow/sveltekit";

// The SDK defaults to src/routes and workflows. Both live elsewhere here.
const workflowOptions = {
  dirs: ["workflow"],
  routesDir: "app/src/routes",
  sourcemap: false,
};

export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/outputs/**",
        "**/.workflow-data/**",
        "**/fixtures/**/*.pdf",
      ],
    },
  },
  ssr: { noExternal: ["@lucide/svelte"] },
  plugins: [
    {
      name: "local-auth",
      configResolved(config) {
        // The SDK runs steps outside SvelteKit's virtual environment modules.
        if (config.command === "serve") {
          const serverEnv = loadEnv(config.mode, config.envDir, [
            "AI_",
            "DATABASE_URL",
            "NEON_AUTH_DELETE_KEY",
            "NEON_PROJECT_ID",
            "NEON_BRANCH_ID",
          ]);
          for (const [name, value] of Object.entries(serverEnv))
            process.env[name] ??= value;
        }
        const host = config.server.host;
        if (
          config.command === "serve" &&
          loadEnv(config.mode, config.envDir, "DEV_AUTH_").DEV_AUTH_BYPASS ===
            "true" &&
          host !== undefined &&
          host !== false &&
          !["localhost", "127.0.0.1", "::1"].includes(String(host))
        )
          throw new Error("Local sign-in requires a loopback listener.");
      },
    },
    sveltekit({
      adapter: adapter(),
      files: { src: "app/src", assets: "app/static" },
    }),
    workflowPlugin(workflowOptions),
  ],
});
