import { defineMiddleware } from "astro:middleware";
import { SECURITY_HEADERS } from "./lib/security-headers";

/** Only the live site may be indexed: stage, Previews and deployment URLs are all noindex. */
const INDEXED_HOST = "station24.ca";

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  if (context.url.host !== INDEXED_HOST && !response.headers.has("x-robots-tag")) {
    response.headers.set("x-robots-tag", "noindex");
  }
  return response;
});
