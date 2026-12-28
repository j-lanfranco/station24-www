import { bindings, defineConfig } from "cf/config";

// agents.host builds and deploys this Worker. Its name, account and domains are the platform's,
// and it supplies every AGENTSHOST_ value; the ones below are for local runs.
export default defineConfig({
  worker: {
    name: "ste-mwb45xfcpdk2oke3tc70",
    compatibilityDate: "2026-09-01",
    observability: { enabled: true },
    assets: { htmlHandling: "auto-trailing-slash" },
    env: {
      AGENTSHOST_SITE_ID: bindings.text("ste_mwb45xfcpdk2oke3tc70"),
      AGENTSHOST_SITE_URL: bindings.text("https://station24.ca"),
      AGENTSHOST_API_URL: bindings.text("https://agents.host/api/v1"),
      AGENTSHOST_TURNSTILE_SITEKEY: bindings.text("0x4AAAAAAFyRuZ__Oj1Tt6OX"),
    },
  },
});
