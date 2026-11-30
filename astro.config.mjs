// @ts-check
import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

// Pages are prerendered unless they opt out with `export const prerender = false`:
// the news pages and the form endpoints read the agents.host data lists per request.
export default defineConfig({
  site: "https://station24.ca",
  adapter: cloudflare({ imageService: "compile" }),
});
