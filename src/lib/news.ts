import { Marked, type Tokens } from "marked";
import { queryRecords, type Page, type Query } from "./agents-host";

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  cover_image?: StoredFile;
  cover_alt?: string;
  category?: "company" | "projects" | "industry" | "services";
  tags?: string[];
  author?: string;
  published_at: string;
  language?: "en" | "fr";
}

export const categoryLabel: Record<NonNullable<Article["category"]>, string> = {
  company: "Company news",
  projects: "Projects",
  industry: "Industry",
  services: "Products & services",
};

const CACHE_SECONDS = 60;
export const PAGE_SIZE = 12;

/** Rounded to the minute so equal queries share a cache entry until the next scheduled article can appear. */
const visibleNow = () => {
  const minute = Math.floor(Date.now() / 60_000) * 60_000;
  return { published_at: { lte: new Date(minute).toISOString() }, language: "en" };
};

const cached = async <T>(query: Query): Promise<Page<T>> => {
  const cache = (globalThis.caches as CacheStorage & { default?: Cache } | undefined)?.default;
  const key = new Request(`https://news.cache.station24.ca/${encodeURIComponent(JSON.stringify(query))}`);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  const page = await queryRecords<T>("news", query);
  await cache?.put(key, new Response(JSON.stringify(page), { headers: { "cache-control": `max-age=${CACHE_SECONDS}` } }));
  return page;
};

const newestFirst = [{ field: "published_at", direction: "desc" as const }];

export const latestArticles = (limit: number) =>
  cached<Article>({ where: visibleNow(), orderBy: newestFirst, limit, total: false });

export const articlesPage = (after?: string) =>
  cached<Article>({ where: visibleNow(), orderBy: newestFirst, limit: PAGE_SIZE, after, total: false });

export const articleBySlug = async (slug: string) =>
  (await cached<Article>({ where: { ...visibleNow(), slug }, limit: 1, total: false })).records[0];

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const SAFE_HREF = /^(https?:|mailto:|tel:|\/|#)/i;

/** Articles are written by members and agents; raw HTML and script URLs are rendered inert. */
const markdown = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }: Tokens.HTML | Tokens.Tag) => escapeHtml(text),
    link({ href, title, tokens }: Tokens.Link) {
      const label = this.parser.parseInline(tokens);
      if (!SAFE_HREF.test(href)) return label;
      const external = /^https?:/i.test(href) && !/^https?:\/\/(www\.)?station24\.ca/i.test(href);
      return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external ? ' rel="noopener" target="_blank"' : ""}>${label}</a>`;
    },
    image({ href, title, text }: Tokens.Image) {
      if (!/^(https:|\/)/i.test(href)) return escapeHtml(text);
      return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${title ? ` title="${escapeHtml(title)}"` : ""} loading="lazy" />`;
    },
  },
});

export const renderArticleBody = (body: string) => markdown.parse(body, { async: false }) as string;

const dateFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Toronto" });
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
