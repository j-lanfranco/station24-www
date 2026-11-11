import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";

export const prerender = false;

/** The forms are on prerendered pages, so they learn the Turnstile sitekey the platform gives the Worker here. */
export const GET: APIRoute = () =>
  new Response(JSON.stringify({ sitekey: env.AGENTSHOST_TURNSTILE_SITEKEY ?? null }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=300" },
  });
