import { env } from "cloudflare:workers";

export interface Page<T> {
  records: T[];
  total?: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface Query {
  where?: Record<string, unknown>;
  orderBy?: { field: string; direction: "asc" | "desc" }[];
  limit?: number;
  after?: string;
  total?: boolean;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`agents.host API answered ${status}`);
  }
}

const call = async (path: string, init: RequestInit = {}) => {
  const response = await fetch(`${env.AGENTSHOST_API_URL}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env.AGENTSHOST_API_KEY}`, "content-type": "application/json", ...init.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body);
  return body;
};

export const queryRecords = <T>(list: string, query: Query): Promise<Page<T>> =>
  call(`/lists/${list}/records/query`, { method: "POST", body: JSON.stringify(query) });

export const createRecord = <T>(list: string, fields: Record<string, unknown>): Promise<T> =>
  call(`/lists/${list}/records`, { method: "POST", body: JSON.stringify(fields) });

export const updateRecord = <T>(list: string, id: string, fields: Record<string, unknown>): Promise<T> =>
  call(`/lists/${list}/records/${id}`, { method: "PATCH", body: JSON.stringify(fields) });

export type HumanCheck = "passed" | "failed" | "unavailable";

/** The platform holds the Turnstile secret, so the token is checked through it rather than with Siteverify. */
export const verifyHumanCheck = async (token: string, remoteip: string): Promise<HumanCheck> => {
  const response = await fetch(`${env.AGENTSHOST_API_URL}/site/turnstile`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.AGENTSHOST_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ token, remoteip }),
  });
  if (response.status === 409) return "passed"; // Turnstile is off for the site
  if (response.status === 503) return "unavailable";
  const body = (await response.json().catch(() => null)) as { success?: boolean } | null;
  return body?.success ? "passed" : "failed";
};

export interface SiteEmail {
  to: string[];
  subject: string;
  text: string;
  replyTo?: string;
  key?: string;
}

export const sendSiteEmail = async (email: SiteEmail) => {
  const response = await fetch(`${env.AGENTSHOST_API_URL}/site/email`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.AGENTSHOST_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(email),
  });
  if (!response.ok) throw new ApiError(response.status, await response.text().catch(() => ""));
};

/** Requests reach the Worker through the platform, which puts the visitor first in X-Forwarded-For. */
export const visitorAddress = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("cf-connecting-ip") || "";
