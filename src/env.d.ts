/// <reference types="astro/client" />

// Written into every build's Worker by agents.host (the site contract, "Bindings").
declare namespace Cloudflare {
  interface Env {
    AGENTSHOST_SITE_ID: string;
    AGENTSHOST_SITE_URL: string;
    AGENTSHOST_API_URL: string;
    AGENTSHOST_API_KEY: string;
    AGENTSHOST_TURNSTILE_SITEKEY?: string;
  }
}
