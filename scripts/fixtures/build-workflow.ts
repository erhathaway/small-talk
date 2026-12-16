/**
 * Build the same standalone routes as the Workflow CLI for local fixture runs.
 * Canvas loads a native binary for this machine. Leave that import for Bun to
 * resolve at runtime, since the CLI's default bundler only handles JS here.
 * The hosted app builds separately through the SvelteKit plugin.
 */
import { StandaloneBuilder } from "@workflow/builders";

const routes = "./.well-known/workflow/v1";
await new StandaloneBuilder({
  workingDir: process.cwd(),
  dirs: ["workflow"],
  buildTarget: "standalone",
  externalPackages: ["@napi-rs/canvas", "pdfjs-dist"],
  stepsBundlePath: routes + "/__step_registrations.mjs",
  workflowsBundlePath: routes + "/flow.mjs",
  webhookBundlePath: routes + "/webhook.mjs",
}).build();
