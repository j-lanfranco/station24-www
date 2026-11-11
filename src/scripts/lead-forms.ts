interface Turnstile {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  getResponse(widgetId: string): string | undefined;
  reset(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Cloudflare's always-passing test key: the real sitekey only renders on the site's own hosts. */
const LOCAL_TEST_SITEKEY = "1x00000000000000000000AA";

let turnstileReady: Promise<Turnstile> | undefined;
const loadTurnstile = () =>
  (turnstileReady ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not load")));
    script.onerror = () => reject(new Error("Turnstile did not load"));
    document.head.append(script);
  }));

let sitekeyReady: Promise<string | null> | undefined;
const loadSitekey = () =>
  (sitekeyReady ??= location.hostname === "localhost"
    ? Promise.resolve(LOCAL_TEST_SITEKEY)
    : fetch("/api/human-check")
        .then((r) => r.json() as Promise<{ sitekey: string | null }>)
        .then((r) => r.sitekey)
        .catch(() => null));

interface Answer {
  ok?: boolean;
  error?: string;
  issues?: Record<string, string>;
}

const setStatus = (form: HTMLFormElement, message: string, tone: "ok" | "error" | "busy") => {
  const status = form.querySelector<HTMLElement>("[data-status]");
  if (!status) return;
  status.textContent = message;
  status.dataset.tone = tone;
};

const showIssues = (form: HTMLFormElement, issues: Record<string, string> = {}) => {
  for (const field of form.querySelectorAll<HTMLElement>("[data-issue]")) {
    const issue = issues[field.dataset.issue ?? ""];
    field.textContent = issue ?? "";
    field.closest(".field")?.classList.toggle("invalid", Boolean(issue));
  }
};

const enhance = async (form: HTMLFormElement) => {
  const holder = form.querySelector<HTMLElement>("[data-human-check]");
  let widgetId: string | undefined;

  const sitekey = await loadSitekey();
  if (holder && sitekey) {
    try {
      const turnstile = await loadTurnstile();
      widgetId = turnstile.render(holder, { sitekey, theme: form.dataset.theme ?? "auto", size: "flexible" });
    } catch {
      setStatus(form, "The security check could not load. Please refresh the page, or email us instead.", "error");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
    const data = Object.fromEntries(new FormData(form).entries()) as Record<string, unknown>;
    data.consent = form.querySelector<HTMLInputElement>("input[name=consent]")?.checked ?? false;
    data.page = location.pathname;
    if (widgetId && window.turnstile) data["cf-turnstile-response"] = window.turnstile.getResponse(widgetId) ?? "";

    if (button) button.disabled = true;
    setStatus(form, "Sending…", "busy");
    showIssues(form);
    try {
      const response = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const answer = (await response.json().catch(() => ({}))) as Answer;
      if (response.ok && answer.ok) {
        form.reset();
        form.classList.add("sent");
        setStatus(form, form.dataset.success ?? "Thank you.", "ok");
      } else {
        showIssues(form, answer.issues);
        setStatus(form, answer.error ?? "Something went wrong. Please try again.", "error");
      }
    } catch {
      setStatus(form, "We couldn't reach the server. Please check your connection and try again.", "error");
    } finally {
      if (button) button.disabled = false;
      if (widgetId && window.turnstile) window.turnstile.reset(widgetId);
    }
  });
};

export const enhanceLeadForms = () => {
  for (const form of document.querySelectorAll<HTMLFormElement>("form[data-lead-form]")) void enhance(form);
};
