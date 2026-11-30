import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { sendSiteEmail, verifyHumanCheck, visitorAddress } from "../../lib/agents-host";
import { SERVICE_INTERESTS, saveSubmission, type ServiceInterest, type Submission } from "../../lib/leads";

export const prerender = false;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Fields = Record<string, unknown>;
type Issues = Record<string, string>;

const text = (fields: Fields, name: string, max: number) => {
  const value = fields[name];
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const parse = (fields: Fields, sourceUrl: string): { submission?: Submission; issues: Issues } => {
  const issues: Issues = {};
  const kind = fields.kind === "newsletter" ? "newsletter" : "enquiry";
  const name = text(fields, "name", 200);
  const email = text(fields, "email", 320)?.toLowerCase();
  const message = text(fields, "message", 5000);
  const interest = text(fields, "service_interest", 40);
  const consent = fields.consent === true || fields.consent === "on" || fields.consent === "yes";

  if (!name) issues.name = "Please enter your name.";
  if (!email || !EMAIL.test(email)) issues.email = "Please enter a valid email address.";
  if (kind === "enquiry" && !message) issues.message = "Please tell us how we can help.";
  if (kind === "newsletter" && !consent) issues.consent = "Please tick the box to subscribe.";
  if (Object.keys(issues).length > 0 || !name || !email) return { issues };

  return {
    issues,
    submission: {
      kind,
      name,
      email,
      company: text(fields, "company", 200),
      phone: text(fields, "phone", 50),
      jobTitle: text(fields, "job_title", 200),
      serviceInterest: interest && interest in SERVICE_INTERESTS ? (interest as ServiceInterest) : kind === "enquiry" ? "general" : undefined,
      message,
      consent,
      sourceUrl,
    },
  };
};

const NOTIFY = "solutions@station24.ca";

const subjectFor = (s: Submission) =>
  s.kind === "newsletter"
    ? `Newsletter sign-up: ${s.name}${s.company ? `, ${s.company}` : ""}`
    : `Website enquiry: ${s.name}${s.company ? `, ${s.company}` : ""}`;

/** The team learns of every submission by email too; the lead is already saved, so a refused mail only logs. */
const notifyTeam = async (s: Submission, outcome: string, id: string) => {
  const lines = [
    s.kind === "newsletter"
      ? `${s.name} <${s.email}> signed up for the newsletter from ${s.sourceUrl}.`
      : `${s.name} <${s.email}> sent an enquiry from ${s.sourceUrl}.`,
    "",
    s.company && `Company: ${s.company}`,
    s.jobTitle && `Job title: ${s.jobTitle}`,
    s.phone && `Phone: ${s.phone}`,
    s.serviceInterest && `Interested in: ${SERVICE_INTERESTS[s.serviceInterest]}`,
    `Newsletter: ${s.consent ? "opted in" : "not opted in"}`,
    "",
    s.message,
    "",
    `Lead ${outcome === "created" ? "created" : "updated"} in agents.host (Leads, ${id}). Reply to this email to answer them.`,
  ].filter((line) => line !== undefined);
  try {
    await sendSiteEmail({ to: [NOTIFY], subject: subjectFor(s), text: lines.join("\n"), replyTo: s.email, key: `${s.kind}:${id}:${Date.now()}` });
  } catch (error) {
    console.error(`${s.kind} notification not sent`, error);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!request.headers.get("content-type")?.includes("application/json")) return json(415, { error: "Send JSON." });
  const fields = (await request.json().catch(() => null)) as Fields | null;
  if (!fields || typeof fields !== "object") return json(400, { error: "Send JSON." });

  if (typeof fields.website === "string" && fields.website) return json(200, { ok: true }); // honeypot

  const origin = env.AGENTSHOST_SITE_URL ?? "https://station24.ca";
  const page = text(fields, "page", 300) ?? "/";
  const sourceUrl = new URL(page.startsWith("/") ? page : "/", origin).toString();
  const { submission, issues } = parse(fields, sourceUrl);
  if (!submission) return json(400, { error: "Please check the highlighted fields.", issues });

  const check = await verifyHumanCheck(text(fields, "cf-turnstile-response", 4096) ?? "", visitorAddress(request));
  if (check === "unavailable") return json(503, { error: "We couldn't verify the form just now. Please try again in a minute." });
  if (check === "failed") return json(403, { error: "Please complete the security check and send again.", reason: "human-check-failed" });

  try {
    const saved = await saveSubmission(submission);
    const ctx = (locals as { cfContext?: ExecutionContext }).cfContext;
    const notifying = notifyTeam(submission, saved.outcome, saved.id);
    ctx ? ctx.waitUntil(notifying) : await notifying;
    return json(200, { ok: true });
  } catch (error) {
    console.error("lead not saved", error);
    return json(502, { error: `We couldn't save your message. Please email us at ${NOTIFY}.` });
  }
};
