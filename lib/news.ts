import Parser from "rss-parser";
import type {
  Article,
  FreshnessTier,
  NewsCategory,
  NewsPayload,
  NewsTopic,
  StoryPlatform,
  VideoStory,
} from "@/lib/types";
import {
  ARTICLE_FEEDS,
  NEWS_SOURCE_NAMES,
  VIDEO_FEEDS,
  VIDEO_SOURCE_NAMES,
} from "@/lib/news-feeds";

export const revalidate = 900;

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

function normalizedUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  for (const key of Array.from(url.searchParams.keys())) {
    if (/^(utm_.+|fbclid|gclid|ref|ref_src|source)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  return url.toString();
}

function validRssHubBaseUrl(): string {
  const raw = process.env.RSSHUB_BASE_URL?.trim();
  if (!raw) throw new Error("RSSHUB_BASE_URL is not configured");
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("RSSHUB_BASE_URL must use HTTP or HTTPS");
  }
  return url.href.replace(/\/+$/, "");
}

function feedFreshness(forceRefresh: boolean, beta = false): FreshnessTier {
  if (beta) return "beta";
  return forceRefresh ? "live" : "cached";
}

function headlineTokens(title: string): Set<string> {
  const ignored = new Set(["a", "an", "and", "for", "in", "of", "on", "the", "to", "with"]);
  return new Set(
    title.toLowerCase().replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 1 && !ignored.has(token)),
  );
}

function similarHeadline(left: ReadonlySet<string>, right: ReadonlySet<string>): boolean {
  const smaller = left.size <= right.size ? left : right;
  const larger = smaller === left ? right : left;
  if (smaller.size < 4 || larger.size - smaller.size > 1) return false;
  let shared = 0;
  smaller.forEach((token) => {
    if (larger.has(token)) shared += 1;
  });
  return shared / smaller.size >= 0.85;
}

function dedupeItems<T extends { source: string; link: string; title: string }>(
  items: T[],
): T[] {
  const seenUrls = new Set<string>();
  const seenHeadlines: Array<{ source: string; tokens: Set<string> }> = [];
  return items.filter((item) => {
    const url = normalizedUrl(item.link);
    if (seenUrls.has(url)) return false;
    const tokens = headlineTokens(item.title);
    if (seenHeadlines.some((seen) =>
      seen.source !== item.source && similarHeadline(tokens, seen.tokens),
    )) {
      return false;
    }
    seenUrls.add(url);
    seenHeadlines.push({ source: item.source, tokens });
    return true;
  });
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
    const articles = parsed.items.slice(0, 15).flatMap((rawItem) => {
      const item = rawItem as RawItem;
      const title = cleanArticleText(item.title);
      const link = normalizeUrl(item.link, feed.url);
      if (!title || !link) return [];
      const platform: StoryPlatform = feed.platform ?? "web";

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
        topic: feed.topic,
        platform,
        freshnessTier: feedFreshness(forceRefresh),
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
    let xml: string;
    let usedRssHub = false;
    try {
      xml = await fetchXml(feed.url, forceRefresh);
    } catch (directError) {
      if (!process.env.RSSHUB_BASE_URL?.trim()) throw directError;
      const base = validRssHubBaseUrl();
      const channelId = new URL(feed.url).searchParams.get("channel_id");
      if (!channelId) throw directError;
      try {
        xml = await fetchXml(`${base}/youtube/channel/${encodeURIComponent(channelId)}`, forceRefresh);
        usedRssHub = true;
      } catch (mirrorError) {
        const directMessage = directError instanceof Error ? directError.message : "unknown error";
        const mirrorMessage = mirrorError instanceof Error ? mirrorError.message : "unknown error";
        throw new Error(`YouTube feed failed (${directMessage}); RSSHub fallback failed (${mirrorMessage})`);
      }
    }
    const parsed = await parser.parseString(xml);
    const channelAvatar = channelImageUrl(xml, feed.url);
    const videos = parsed.items.slice(0, 15).flatMap((rawItem) => {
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
        topic: feed.topic,
        platform: "youtube" as const,
        freshnessTier: feedFreshness(forceRefresh, usedRssHub),
      }];
    });
    return { source: feed.source, videos };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown feed error";
    return { source: feed.source, videos: [], error: `${feed.source} videos: ${message}` };
  }
}

type RssHubSocialResult = {
  source: string;
  articles: Article[];
  error?: string;
};

async function fetchRssHubSocial(forceRefresh: boolean): Promise<RssHubSocialResult | null> {
  const configured = Boolean(process.env.RSSHUB_BASE_URL?.trim());
  if (!configured) return null;
  const source = "RSSHub Social · #technology";
  try {
    const url = `${validRssHubBaseUrl()}/mastodon/hashtag/technology`;
    const xml = await fetchXml(url, forceRefresh);
    const parsed = await parser.parseString(xml);
    const articles = parsed.items.slice(0, 15).flatMap((rawItem) => {
      const item = rawItem as RawItem;
      const title = cleanArticleText(item.title);
      const link = normalizeUrl(item.link, url);
      if (!title || !link) return [];
      const summary = rssPreview(item.contentSnippet);
      return [{
        id: stableId(source, link),
        title,
        link,
        source,
        summary,
        image: articleImage(item, url),
        publishedAt: parsePublishedAt(item),
        category: categorize(title, summary),
        topic: "Gadgets" as NewsTopic,
        platform: "social" as StoryPlatform,
        freshnessTier: feedFreshness(forceRefresh, true),
      }];
    });
    return { source, articles };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown RSSHub error";
    return { source, articles: [], error: `${source}: ${message}` };
  }
}

type YouTubeApiResponse = {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      description?: string;
      publishedAt?: string;
      channelTitle?: string;
      channelId?: string;
      thumbnails?: Record<string, { url?: string }>;
    };
  }>;
};

type YouTubeApiResult = {
  source: string;
  videos: VideoStory[];
  error?: string;
};

async function fetchYouTubeTrending(forceRefresh: boolean): Promise<YouTubeApiResult | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return null;
  const source = "YouTube Trending";
  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.search = new URLSearchParams({
      part: "snippet",
      chart: "mostPopular",
      regionCode: "US",
      videoCategoryId: "28",
      maxResults: "15",
      key: apiKey,
    }).toString();
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10_000),
      ...(forceRefresh ? { cache: "no-store" as const } : { next: { revalidate } }),
    });
    if (!response.ok) throw new Error(`YouTube API returned HTTP ${response.status}`);
    const result = await response.json() as YouTubeApiResponse;
    const videos = (result.items ?? []).flatMap((item) => {
      const videoId = item.id?.trim();
      const title = cleanArticleText(item.snippet?.title);
      if (!videoId || !/^[\w-]{11}$/.test(videoId) || !title) return [];
      const thumbnails = item.snippet?.thumbnails ?? {};
      const thumbnail = thumbnails.maxres?.url ?? thumbnails.high?.url ??
        thumbnails.medium?.url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      const description = rssPreview(item.snippet?.description);
      const parsedDate = item.snippet?.publishedAt
        ? Date.parse(item.snippet.publishedAt)
        : NaN;
      return [{
        id: videoId,
        videoId,
        title,
        link: `https://www.youtube.com/watch?v=${videoId}`,
        source: item.snippet?.channelTitle?.trim() || source,
        channelAvatar: null,
        summary: description,
        thumbnail,
        publishedAt: Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : null,
        topic: "Gadgets" as NewsTopic,
        platform: "youtube" as StoryPlatform,
        freshnessTier: feedFreshness(forceRefresh),
      }];
    });
    return { source, videos };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown YouTube API error";
    return { source, videos: [], error: `${source}: ${message}` };
  }
}

function storyHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36);
}

function attachStoryClusters(articles: Article[], videos: VideoStory[]) {
  const stories = [
    ...articles.map((item) => ({ key: `article:${item.id}`, title: item.title })),
    ...videos.map((item) => ({ key: `video:${item.id}`, title: item.title })),
  ];
  const groups: Array<{ clusterId: string; tokens: Set<string>; keys: string[] }> = [];
  stories.forEach((story) => {
    const tokens = headlineTokens(story.title);
    const group = groups.find((candidate) => similarHeadline(tokens, candidate.tokens));
    if (group) group.keys.push(story.key);
    else groups.push({
      clusterId: `story-${storyHash([...tokens].sort().join(" "))}`,
      tokens,
      keys: [story.key],
    });
  });
  const clusterIds = new Map(
    groups
      .filter((group) => group.keys.length > 1)
      .flatMap((group) => group.keys.map((key) => [key, group.clusterId] as const)),
  );
  return {
    articles: articles.map((item) => ({
      ...item,
      ...(clusterIds.has(`article:${item.id}`)
        ? { clusterId: clusterIds.get(`article:${item.id}`) }
        : {}),
    })),
    videos: videos.map((item) => ({
      ...item,
      ...(clusterIds.has(`video:${item.id}`)
        ? { clusterId: clusterIds.get(`video:${item.id}`) }
        : {}),
    })),
  };
}

export async function getNews(forceRefresh = false): Promise<NewsPayload> {
  const [settledArticles, settledVideos, optionalResults] = await Promise.all([
    Promise.allSettled(ARTICLE_FEEDS.map((feed) => fetchArticles(feed, forceRefresh))),
    Promise.allSettled(VIDEO_FEEDS.map((feed) => fetchVideos(feed, forceRefresh))),
    Promise.allSettled([fetchRssHubSocial(forceRefresh), fetchYouTubeTrending(forceRefresh)]),
  ]);
  const articleResults = settledArticles.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    const source = ARTICLE_FEEDS[index].source;
    const message = result.reason instanceof Error ? result.reason.message : "Unknown feed error";
    return { source, articles: [], error: `${source}: ${message}` };
  });
  const videoResults = settledVideos.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    const source = VIDEO_FEEDS[index].source;
    const message = result.reason instanceof Error ? result.reason.message : "Unknown feed error";
    return { source, videos: [], error: `${source} videos: ${message}` };
  });
  const socialResult = optionalResults[0].status === "fulfilled"
    ? optionalResults[0].value
    : {
      source: "RSSHub Social · #technology",
      articles: [],
      error: `RSSHub Social: ${optionalResults[0].reason instanceof Error ? optionalResults[0].reason.message : "Unknown error"}`,
    };
  if (socialResult) articleResults.push(socialResult);
  const youtubeTrending = optionalResults[1].status === "fulfilled"
    ? optionalResults[1].value
    : {
      source: "YouTube Trending",
      videos: [],
      error: `YouTube Trending: ${optionalResults[1].reason instanceof Error ? optionalResults[1].reason.message : "Unknown error"}`,
    };
  if (youtubeTrending) videoResults.push(youtubeTrending);
  const dedupedArticles = dedupeItems(articleResults
    .flatMap((result) => result.articles)
    .sort((left, right) => {
      const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
      const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
      return rightTime - leftTime;
    }));
  const dedupedVideos = dedupeItems(videoResults
    .flatMap((result) => result.videos)
    .sort((left, right) => {
      const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
      const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
      return rightTime - leftTime;
    }));
  const { articles, videos } = attachStoryClusters(dedupedArticles, dedupedVideos);
  const newsSourceNames = [
    ...NEWS_SOURCE_NAMES,
    ...(process.env.RSSHUB_BASE_URL?.trim() ? ["RSSHub Social · #technology"] : []),
  ];
  const videoSourceNames = [
    ...VIDEO_SOURCE_NAMES,
    ...(process.env.YOUTUBE_API_KEY?.trim() ? ["YouTube Trending"] : []),
  ];

  return {
    articles,
    videos,
    activeSources: articleResults
      .filter((result) => !result.error)
      .map((result) => result.source),
    activeVideoSources: videoResults
      .filter((result) => !result.error)
      .map((result) => result.source),
    newsSourceNames,
    videoSourceNames,
    newsFeedCount: newsSourceNames.length,
    videoFeedCount: videoSourceNames.length,
    errors: [...articleResults, ...videoResults]
      .flatMap((result) => (result.error ? [result.error] : [])),
    updatedAt: new Date().toISOString(),
  };
}
