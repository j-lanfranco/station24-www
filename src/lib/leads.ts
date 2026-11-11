import { ApiError, createRecord, queryRecords, updateRecord } from "./agents-host";

/** Kept word for word on each lead as evidence of consent; change it only together with the forms that show it. */
export const CONSENT_TEXT =
  "Yes, send me Station 24 news and updates by email. I can unsubscribe at any time using the link in every email.";

export const SERVICE_INTERESTS = {
  procurement: "Procurement and sourcing",
  logistics: "Logistics coordination",
  project_startup: "Project start-up management",
  supply_chain: "Supply chain, kitting and delivery",
  general: "General enquiry",
} as const;

export type ServiceInterest = keyof typeof SERVICE_INTERESTS;

export interface Submission {
  kind: "enquiry" | "newsletter";
  name: string;
  email: string;
  company?: string;
  phone?: string;
  jobTitle?: string;
  serviceInterest?: ServiceInterest;
  message?: string;
  consent: boolean;
  sourceUrl: string;
}

interface Lead {
  id: string;
  name?: string;
  company?: string;
  phone?: string;
  job_title?: string;
  service_interest?: ServiceInterest;
  message?: string;
  tags?: string[];
  marketing_consent?: boolean;
  email_status?: "active" | "unsubscribed" | "bounced";
}

const MESSAGE_LIMIT = 10_000;
const TAG_LIMIT = 20;

/** Keeps every enquiry a lead ever sent, newest last, dropping the oldest text when the field is full. */
const appendMessage = (previous: string | undefined, next: string, at: string) => {
  if (!previous) return next;
  const joined = `${previous}\n\n--- ${at} (website) ---\n${next}`;
  return joined.length <= MESSAGE_LIMIT ? joined : `…${joined.slice(joined.length - MESSAGE_LIMIT + 1)}`;
};

const mergeTags = (existing: string[] | undefined, added: string[]) =>
  [...new Set([...(existing ?? []), ...added])].slice(0, TAG_LIMIT);

const tagsFor = (submission: Submission) => [submission.kind === "newsletter" ? "newsletter" : "enquiry"];

const consentFields = (at: string) => ({ marketing_consent: true, consent_at: at, consent_text: CONSENT_TEXT });

const findByEmail = async (email: string) =>
  (await queryRecords<Lead>("leads", { where: { email }, limit: 1, total: false })).records[0];

const newLead = (s: Submission, at: string) => ({
  name: s.name,
  email: s.email,
  company: s.company,
  phone: s.phone,
  job_title: s.jobTitle,
  service_interest: s.serviceInterest,
  message: s.message,
  language: "en",
  lead_status: "new",
  source: "website",
  source_url: s.sourceUrl,
  tags: tagsFor(s),
  email_status: "active",
  ...(s.consent ? consentFields(at) : { marketing_consent: false }),
});

/**
 * Fills what the lead lacks and never overwrites what a member recorded. Ticking the box
 * again cannot undo an unsubscribe or a bounce: that is tagged for a member to review.
 */
const changesFor = (lead: Lead, s: Submission, at: string) => {
  const blocked = lead.email_status === "unsubscribed" || lead.email_status === "bounced";
  const added = tagsFor(s);
  if (s.consent && blocked) added.push("resubscribe-requested");
  if (s.kind === "enquiry") added.push("returning");
  return {
    ...(lead.name ? {} : { name: s.name }),
    ...(lead.company || !s.company ? {} : { company: s.company }),
    ...(lead.phone || !s.phone ? {} : { phone: s.phone }),
    ...(lead.job_title || !s.jobTitle ? {} : { job_title: s.jobTitle }),
    ...(lead.service_interest || !s.serviceInterest ? {} : { service_interest: s.serviceInterest }),
    ...(s.message ? { message: appendMessage(lead.message, s.message, at) } : {}),
    tags: mergeTags(lead.tags, added),
    ...(s.consent && !blocked && !lead.marketing_consent ? consentFields(at) : {}),
  };
};

const isDuplicateEmail = (error: unknown) => error instanceof ApiError && (error.status === 409 || error.status === 400) && JSON.stringify(error.body).includes("email");

export type SaveResult = { outcome: "created" | "updated"; id: string };

/** One lead per address: a second submission updates the first, including when two arrive at once. */
export const saveSubmission = async (submission: Submission): Promise<SaveResult> => {
  const at = new Date().toISOString();
  const existing = await findByEmail(submission.email);
  if (existing) {
    await updateRecord("leads", existing.id, changesFor(existing, submission, at));
    return { outcome: "updated", id: existing.id };
  }
  try {
    const created = await createRecord<{ id: string }>("leads", newLead(submission, at));
    return { outcome: "created", id: created.id };
  } catch (error) {
    if (!isDuplicateEmail(error)) throw error;
    const raced = await findByEmail(submission.email);
    if (!raced) throw error;
    await updateRecord("leads", raced.id, changesFor(raced, submission, at));
    return { outcome: "updated", id: raced.id };
  }
};
