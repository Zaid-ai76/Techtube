import Parser from "rss-parser";
import type { Article, NewsCategory, NewsPayload, VideoStory } from "@/lib/types";

export const revalidate = 900;

const ARTICLE_FEEDS = [
  { source: "OpenAI News", url: "https://openai.com/news/rss.xml" },
  {
    source: "Google AI Blog",
    url: "https://blog.google/innovation-and-ai/technology/ai/rss/",
  },
  { source: "Hugging Face", url: "https://huggingface.co/blog/feed.xml" },
  { source: "MarkTechPost", url: "https://www.marktechpost.com/feed/" },
  {
    source: "MIT Technology Review AI",
    url: "https://www.technologyreview.com/topic/artificial-intelligence/feed/",
  },
  {
    source: "The Verge AI",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
  },
  { source: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { source: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { source: "Hacker News", url: "https://hnrss.org/frontpage" },
] as const;

const VIDEO_FEEDS = [
  {
    source: "Fireship",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA",
  },
  {
    source: "Two Minute Papers",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCbfYPyITQ-7l4upoX8nvctg",
  },
  {
    source: "OpenAI",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCXZCJLdBC09xxGZ6gcdrc6A",
  },
  {
    source: "Google",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCK8sQmJBp8GCxrOtXWBpyEA",
  },
] as const;

type RawItem = {
  title?: string;
  link?: string;
  content?: string;
  contentSnippet?: string;
  pubDate?: string;
  isoDate?: string;
  enclosure?: unknown;
  [key: string]: unknown;
};

const parser = new Parser<RawItem>({
  timeout: 10_000,
  customFields: {
    item: [
      ["media:content", "mediaContent", { keepArray: true }],
      ["media:thumbnail", "mediaThumbnail", { keepArray: true }],
      ["itunes:image", "itunesImage"],
      ["content:encoded", "contentEncoded"],
      ["yt:videoId", "videoId"],
    ],
  },
});

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16)),
    );
}

export function cleanArticleText(value: unknown): string {
  if (typeof value !== "string") return "";
  const decoded = decodeEntities(value);
  const withoutUnsafeBlocks = decoded
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ");
  return withoutUnsafeBlocks.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function rssPreview(value: unknown): string {
  const text = cleanArticleText(value);
  if (text.length <= 150) return text;
  const prefix = text.slice(0, 149);
  const lastSpace = prefix.lastIndexOf(" ");
  return `${(lastSpace > 0 ? prefix.slice(0, lastSpace) : prefix).trimEnd()}…`;
}

function normalizeUrl(value: unknown, baseUrl: string): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim(), baseUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function findImageUrl(value: unknown, baseUrl: string): string | null {
  if (Array.isArray(value)) {
    for (const candidate of value) {
      const found = findImageUrl(candidate, baseUrl);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== "object") return null;

  const record = value as Record<string, unknown>;
  for (const key of ["url", "href", "src", "@_url", "@_href", "$"]) {
    const candidate = record[key];
    if (typeof candidate === "string") {
      const normalized = normalizeUrl(candidate, baseUrl);
      if (normalized) return normalized;
    } else if (candidate && typeof candidate === "object") {
      const nested = findImageUrl(candidate, baseUrl);
      if (nested) return nested;
    }
  }
  return null;
}

function articleImage(item: RawItem, baseUrl: string): string | null {
  const directImage = findImageUrl(
    [
      item.mediaContent,
      item.mediaThumbnail,
      item.itunesImage,
      item.enclosure,
    ],
    baseUrl,
  );
  if (directImage) return directImage;

  const htmlContent = [item.contentEncoded, item.content, item.contentSnippet]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  const imageTag = htmlContent.match(/<img\b[^>]*>/i)?.[0];
  if (!imageTag) return null;
  const source = imageTag.match(/\b(?:src|data-src)\s*=\s*["']([^"']+)["']/i)?.[1];
  return normalizeUrl(source, baseUrl);
}

function categorize(title: string, summary: string): NewsCategory {
  const titleText = title.toLowerCase();
  const text = `${title} ${summary}`.toLowerCase();
  if (
    /\b(?:launch\w*|unveil\w*|announc\w*|introduc\w*|rolls?\s+out|debut\w*)\b/.test(
      titleText,
    )
  ) {
    return "Big Launches";
  }
  if (
    /\b(ai tool|new model|open.source|assistant|chatbot|agent|available now)\b/.test(
      text,
    )
  ) {
    return "New AI Tools";
  }
  if (
    /\b(quantum|robot|robotics|breakthrough|discovery|brain.computer|fusion|space|future tech)\b/.test(
      text,
    )
  ) {
    return "Future Tech";
  }
  return "AI & Tech";
}

function parsePublishedAt(item: RawItem): string | null {
  const raw = item.isoDate ?? item.pubDate;
  if (typeof raw !== "string") return null;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function stableId(source: string, link: string): string {
  return `${source}:${link}`;
}

async function fetchXml(url: string, forceRefresh: boolean): Promise<string> {
  const request = {
    headers: { "User-Agent": "TechTube/1.0 (technology news reader)" },
    signal: AbortSignal.timeout(10_000),
  };
  const response = await fetch(
    url,
    forceRefresh
      ? { ...request, cache: "no-store" }
      : { ...request, next: { revalidate } },
  );
  if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}`);
  return response.text();
}

async function fetchArticles(
  feed: (typeof ARTICLE_FEEDS)[number],
  forceRefresh: boolean,
): Promise<{ source: string; articles: Article[]; error?: string }> {
  try {
    const xml = await fetchXml(feed.url, forceRefresh);
    const parsed = await parser.parseString(xml);
    const articles = parsed.items.slice(0, 40).flatMap((rawItem) => {
      const item = rawItem as RawItem;
      const title = cleanArticleText(item.title);
      const link = normalizeUrl(item.link, feed.url);
      if (!title || !link) return [];

      let summary = rssPreview(item.contentSnippet);
      if (
        feed.source === "Hacker News" &&
        summary.startsWith("Article URL:")
      ) {
        summary =
          "Trending on Hacker News; open the story to explore the community discussion.";
      }

      return [{
        id: stableId(feed.source, link),
        title,
        link,
        source: feed.source,
        summary,
        image: articleImage(item, feed.url),
        publishedAt: parsePublishedAt(item),
        category: categorize(title, summary),
      }];
    });
    return { source: feed.source, articles };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown feed error";
    return { source: feed.source, articles: [], error: `${feed.source}: ${message}` };
  }
}

function youtubeVideoId(item: RawItem): string | null {
  const candidates = [item.videoId, item.link, item.id];
  for (const candidate of candidates) {
    const values = Array.isArray(candidate) ? candidate : [candidate];
    for (const value of values) {
      if (typeof value !== "string") continue;
      const directMatch = value.match(/(?:yt:video:|v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/);
      if (directMatch) return directMatch[1];
      if (/^[\w-]{11}$/.test(value)) return value;
    }
  }
  return null;
}

function channelImageUrl(xml: string, baseUrl: string): string | null {
  const imageUrl =
    xml.match(/<(?:logo|itunes:image)\b[^>]*>([^<]+)<\/(?:logo|itunes:image)>/i)?.[1] ??
    xml.match(/<image\b[^>]*>[\s\S]*?<url>([^<]+)<\/url>/i)?.[1];
  return normalizeUrl(imageUrl ? decodeEntities(imageUrl.trim()) : null, baseUrl);
}

async function fetchVideos(
  feed: (typeof VIDEO_FEEDS)[number],
  forceRefresh: boolean,
): Promise<{ source: string; videos: VideoStory[]; error?: string }> {
  try {
    const xml = await fetchXml(feed.url, forceRefresh);
    const parsed = await parser.parseString(xml);
    const channelAvatar = channelImageUrl(xml, feed.url);
    const videos = parsed.items.slice(0, 20).flatMap((rawItem) => {
      const item = rawItem as RawItem;
      const videoId = youtubeVideoId(item);
      const title = cleanArticleText(item.title);
      if (!videoId || !title) return [];
      const link =
        normalizeUrl(item.link, feed.url) ??
        `https://www.youtube.com/watch?v=${videoId}`;
      const summary = rssPreview(item.contentSnippet);
      return [{
        id: videoId,
        videoId,
        title,
        link,
        source: feed.source,
        channelAvatar,
        summary,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        publishedAt: parsePublishedAt(item),
      }];
    });
    return { source: feed.source, videos };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown feed error";
    return { source: feed.source, videos: [], error: `${feed.source} videos: ${message}` };
  }
}

export async function getNews(forceRefresh = false): Promise<NewsPayload> {
  const [articleResults, videoResults] = await Promise.all([
    Promise.all(ARTICLE_FEEDS.map((feed) => fetchArticles(feed, forceRefresh))),
    Promise.all(VIDEO_FEEDS.map((feed) => fetchVideos(feed, forceRefresh))),
  ]);
  const articles = articleResults
    .flatMap((result) => result.articles)
    .sort((left, right) => {
      const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
      const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
      return rightTime - leftTime;
    });
  const videos = videoResults
    .flatMap((result) => result.videos)
    .sort((left, right) => {
      const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
      const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
      return rightTime - leftTime;
    });

  return {
    articles,
    videos,
    activeSources: articleResults
      .filter((result) => !result.error)
      .map((result) => result.source),
    activeVideoSources: videoResults
      .filter((result) => !result.error)
      .map((result) => result.source),
    errors: [...articleResults, ...videoResults]
      .flatMap((result) => (result.error ? [result.error] : [])),
    updatedAt: new Date().toISOString(),
  };
}
