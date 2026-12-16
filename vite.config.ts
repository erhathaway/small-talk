import { localUrl } from "./db/local.ts";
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
  css: {
    postcss: {
      plugins: [
        {
          // Keep Fontsource's language subsets, but don't swap a late font
          // into text the reader can already see.
          postcssPlugin: "stable-fonts",
          Declaration: {
            "font-display"(rule) {
              if (rule.source?.input.file?.includes("@fontsource"))
                rule.value = "optional";
            },
          },
        },
      ],
    },
  },
  server: {
    watch: { ignored: ["**/.postgres/**"] },
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/.postgres/**",
        "**/outputs/**",
        "**/.workflow-data/**",
        "**/fixtures/**/*.pdf",
      ],
    },
  },
  ssr: { noExternal: ["@lucide/svelte"] },
  plugins: [
    {
      name: "local-development",
      enforce: "pre",
      config(_, env) {
        if (env.command !== "serve" || env.isPreview) return;
        // Set these before SvelteKit resolves its private environment.
        // Workflow steps read process.env directly in the same dev server.
        process.env.DATABASE_URL = localUrl;
        process.env.NEON_AUTH_BASE_URL = "";
        const settings = loadEnv(env.mode, process.cwd(), "DEV_AUTH_");
        process.env.DEV_AUTH_BYPASS = settings.DEV_AUTH_BYPASS ?? "true";
      },
      configResolved(config) {
        // The SDK runs steps outside SvelteKit's virtual environment modules.
        if (config.command === "serve") {
          const serverEnv = loadEnv(config.mode, config.envDir, "AI_");
          for (const [name, value] of Object.entries(serverEnv))
            process.env[name] ??= value;
        }
        const host = config.server.host;
        if (
          config.command === "serve" &&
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
