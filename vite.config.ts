import adapter from "@sveltejs/adapter-vercel";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig({
  ssr: { noExternal: ["@lucide/svelte"] },
  plugins: [
    {
      name: "local-auth",
      configResolved(config) {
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
  ],
});
