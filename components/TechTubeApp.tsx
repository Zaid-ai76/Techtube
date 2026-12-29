"use client";

import Image from "next/image";
import appPackage from "../package.json";
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  CirclePlay,
  Clapperboard,
  CloudUpload,
  Copyright,
  Cpu,
  Headphones,
  Heart,
  Home,
  Languages,
  LoaderCircle,
  Menu,
  Library,
  ListVideo,
  LogOut,
  Moon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Share2,
  SkipForward,
  Sparkles,
  Sun,
  ThumbsDown,
  TrendingUp,
  Video,
  UserRound,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import type {
  Article,
  ExplanationLanguage,
  FeedHealth,
  NewsPayload,
  StoryClusterSource,
  VideoStory,
} from "@/lib/types";
import { ARTICLE_FEEDS, NEWS_SOURCE_NAMES, VIDEO_FEEDS, VIDEO_SOURCE_NAMES } from "@/lib/news-feeds";
import {
  appendBehaviorEvent,
  deriveBehaviorProfile,
  deriveTasteEmbedding,
  diversifyFeed,
  parseBehaviorEvents,
  rankTechShots,
  TOPIC_OPTIONS,
  getTopicsForText,
  rankByTopicAffinity,
  lowerTopicScores,
  type BehaviorEvent,
  type BehaviorEventType,
  type TopicId,
  type TopicScores,
} from "@/lib/recommendations";
import { chooseNarrationVoice, rankNarrationVoices, voiceAccent } from "@/lib/voices";
import { useAuth } from "@/components/AuthProvider";
import { AuthSheet } from "@/components/AuthSheet";
import { InterestOnboarding } from "@/components/InterestOnboarding";

type Theme = "dark" | "light";
type TextScale = "small" | "normal" | "large";
type Section = "home" | "tech-shots" | "sources" | "you" | "ai-tools" | "saved" | "profile" | "settings" | "watch" | "read";
type NewsTab = "All" | "Videos" | "AI Tools" | "Future Tech" | "Big Launches";
type SortOrder = "newest" | "oldest";
type EngagementMetric = "likes" | "shares" | "bookmarks";
type EngagementCounts = Record<EngagementMetric, number>;
type EngagementMap = Record<string, EngagementCounts>;
type StoryEmbeddingMap = Record<string, number[]>;
type FeedMode = "for-you" | "latest";
type SpeechSession = {
  text: string;
  id: string;
  label: string;
  resumeAt: number;
};
type ToastAction = { label: string; run: () => void };
type SourcePenalties = Record<string, number>;
const EMPTY_ENGAGEMENTS: EngagementMap = {};
const EMPTY_TOPIC_SCORES: TopicScores = {};
const EMPTY_STORY_EMBEDDINGS: StoryEmbeddingMap = {};
const EMBEDDING_DIMENSIONS = 768;
const MAX_STORY_EMBEDDINGS = 40;
const NEWS_CACHE_KEY = "techtube:news-cache:v1";
const APP_VERSION = appPackage.version;

const NEWS_TABS: NewsTab[] = [
  "All",
  "Videos",
  "AI Tools",
  "Future Tech",
  "Big Launches",
];
const STORAGE_KEYS = {
  bookmarks: "tech-radar:bookmarks:v1",
  savedVideos: "techtube:saved-videos:v1",
  likedVideos: "techtube:liked-videos:v1",
  watchHistory: "techtube:watch-history:v1",
  geminiKey: "techtube:gemini-key:v1",
  theme: "tech-radar:theme:v1",
  textScale: "tech-radar:text-size:v1",
  speechRate: "tech-radar:speech-rate:v1",
  explainLanguage: "tech-radar:explain-language:v1",
  likedArticles: "techtube:liked-articles:v1",
  interests: "techtube:topic-interests:v1",
  onboarding: "techtube:onboarding-complete:v1",
  engagements: "techtube:engagements:v1",
  speechVoice: "techtube:speech-voice:v1",
  readDays: "techtube:reading-days:v1",
  followedSources: "techtube:followed-sources:v1",
  sidebarCollapsed: "techtube:sidebar-collapsed:v1",
  dismissedItems: "techtube:dismissed-items:v1",
  downgradedSources: "techtube:downgraded-sources:v1",
  recentSearches: "techtube:recent-searches:v1",
  readArticles: "techtube:read-articles:v1",
  behaviorEvents: "techtube:behavior-events:v1",
  reviewLinks: "techtube:review-links:v1",
  storyEmbeddings: "techtube:story-embeddings:v1",
};
const PROFILE_DATA_KEYS = [
  STORAGE_KEYS.bookmarks,
  STORAGE_KEYS.savedVideos,
  STORAGE_KEYS.likedVideos,
  STORAGE_KEYS.watchHistory,
  STORAGE_KEYS.likedArticles,
  STORAGE_KEYS.interests,
  STORAGE_KEYS.onboarding,
  STORAGE_KEYS.engagements,
  STORAGE_KEYS.readDays,
  STORAGE_KEYS.geminiKey,
  STORAGE_KEYS.followedSources,
  STORAGE_KEYS.dismissedItems,
  STORAGE_KEYS.downgradedSources,
  STORAGE_KEYS.recentSearches,
  STORAGE_KEYS.readArticles,
  STORAGE_KEYS.behaviorEvents,
  STORAGE_KEYS.reviewLinks,
  STORAGE_KEYS.storyEmbeddings,
] as const;
const PROFILE_DATA_MIGRATION_KEY = "techtube:profile-data-migrated:v2";
const EMPTY_ARTICLES: Article[] = [];
const EMPTY_VIDEOS: VideoStory[] = [];

function scopedProfileKey(key: string, profileId: string | null): string {
  return `${key}:profile:${encodeURIComponent(profileId ?? "guest")}`;
}

function migrateLegacyProfileData(profileId: string | null): void {
  const migrationKey = `${PROFILE_DATA_MIGRATION_KEY}:${encodeURIComponent(profileId ?? "guest")}`;
  if (window.localStorage.getItem(migrationKey) === "true") return;
  for (const key of PROFILE_DATA_KEYS) {
    const scopedKey = scopedProfileKey(key, profileId);
    const legacyValue = window.localStorage.getItem(key);
    if (legacyValue !== null && window.localStorage.getItem(scopedKey) === null) {
      window.localStorage.setItem(scopedKey, legacyValue);
    }
    window.localStorage.removeItem(key);
    window.dispatchEvent(new CustomEvent("tech-radar-storage", { detail: scopedKey }));
  }
  window.localStorage.setItem(migrationKey, "true");
}

function subscribeToStorage(key: string, callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback();
  };
  const onLocalUpdate = (event: Event) => {
    if ((event as CustomEvent<string>).detail === key) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("tech-radar-storage", onLocalUpdate);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("tech-radar-storage", onLocalUpdate);
  };
}

function nullServerSnapshot(): string | null {
  return null;
}

function parseTheme(value: string): Theme {
  return value === "light" ? "light" : "dark";
}

function parseTextScale(value: string): TextScale {
  return value === "small" || value === "large" ? value : "normal";
}

function parseBookmarks(value: string): Article[] {
  try {
    const stored: unknown = JSON.parse(value);
    return Array.isArray(stored) ? stored.filter(isArticle) : [];
  } catch {
    return [];
  }
}

function isVideoStory(value: unknown): value is VideoStory {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return ["id", "videoId", "title", "link", "source", "summary", "thumbnail"]
    .every((key) => typeof record[key] === "string") &&
    typeof record.videoId === "string" &&
    /^[A-Za-z0-9_-]{11}$/.test(record.videoId) &&
    (record.publishedAt === null || typeof record.publishedAt === "string") &&
    (record.channelAvatar === undefined || record.channelAvatar === null || typeof record.channelAvatar === "string");
}

function isStoryClusterSource(value: unknown): value is StoryClusterSource {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.source !== "string" ||
    typeof record.title !== "string" ||
    typeof record.link !== "string" ||
    !(record.publishedAt === null || typeof record.publishedAt === "string") ||
    !["web", "youtube", "social", "community"].includes(String(record.platform))
  ) return false;
  try {
    const url = new URL(record.link);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function parseFeedHealth(value: unknown): FeedHealth[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): FeedHealth[] => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (
      typeof record.source !== "string" ||
      (record.kind !== "news" && record.kind !== "video") ||
      (record.status !== "online" && record.status !== "error") ||
      typeof record.lastSyncedAt !== "string" ||
      typeof record.latencyMs !== "number" ||
      !Number.isFinite(record.latencyMs)
    ) return [];
    return [{
      source: record.source,
      kind: record.kind,
      status: record.status,
      lastSyncedAt: record.lastSyncedAt,
      latencyMs: Math.max(0, record.latencyMs),
      ...(typeof record.error === "string" ? { error: record.error } : {}),
    }];
  });
}

function sanitizeClusterMetadata<T extends Article | VideoStory>(item: T): T {
  return {
    ...item,
    ...(typeof item.clusterId === "string" && item.clusterId.length <= 256
      ? { clusterId: item.clusterId }
      : { clusterId: undefined }),
    ...(typeof item.clusterPrimaryId === "string" && item.clusterPrimaryId.length <= 512
      ? { clusterPrimaryId: item.clusterPrimaryId }
      : { clusterPrimaryId: undefined }),
    ...(Number.isInteger(item.clusterCount) && (item.clusterCount ?? 0) > 1
      ? { clusterCount: Math.min(item.clusterCount ?? 0, 100) }
      : { clusterCount: undefined }),
    ...(Array.isArray(item.clusterSources)
      ? { clusterSources: item.clusterSources.filter(isStoryClusterSource).slice(0, 100) }
      : { clusterSources: undefined }),
  };
}

function parseVideoStories(value: string): VideoStory[] {
  try {
    const stored: unknown = JSON.parse(value);
    return Array.isArray(stored) ? stored.filter(isVideoStory) : [];
  } catch {
    return [];
  }
}

function parseSpeechRate(value: string): number {
  const rate = Number(value);
  return [0.98, 1, 1.25, 1.5].includes(rate) ? rate : 0.98;
}

function parseExplanationLanguage(value: string): ExplanationLanguage {
  return value === "hi" ? "hi" : "en";
}

function parseStringArray(value: string): string[] {
  try {
    const stored: unknown = JSON.parse(value);
    return Array.isArray(stored)
      ? stored.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function parseSourcePenalties(value: string): SourcePenalties {
  try {
    const stored: unknown = JSON.parse(value);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(
      Object.entries(stored as Record<string, unknown>)
        .filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] > 0),
    );
  } catch {
    return {};
  }
}

function dedupeRecentSearches(queries: string[]): string[] {
  const seen = new Set<string>();
  return queries.flatMap((query) => {
    const trimmed = query.trim();
    const normalized = trimmed.toLocaleLowerCase();
    if (!trimmed || seen.has(normalized)) return [];
    seen.add(normalized);
    return [trimmed];
  }).slice(0, 5);
}

function primaryClusterItems<T extends { id: string; clusterId?: string; clusterPrimaryId?: string }>(
  items: T[],
): T[] {
  const primaryByCluster = new Map<string, T>();
  items.forEach((item) => {
    if (!item.clusterId) return;
    const current = primaryByCluster.get(item.clusterId);
    if (!current || item.id === item.clusterPrimaryId) {
      primaryByCluster.set(item.clusterId, item);
    }
  });
  return items.filter((item) =>
    !item.clusterId || primaryByCluster.get(item.clusterId)?.id === item.id,
  );
}

function rankUpNext<T extends { id: string; title: string; summary: string; source: string; publishedAt: string | null }>(
  items: T[],
  activeText: string,
  completedIds: Set<string>,
  followedSources: string[],
): T[] {
  const activeTopics = new Set(getTopicsForText(activeText));
  return [...items].sort((left, right) => {
    const completedDifference = Number(completedIds.has(left.id)) - Number(completedIds.has(right.id));
    if (completedDifference) return completedDifference;
    const topicScore = (item: T) => getTopicsForText(`${item.title} ${item.summary} ${"category" in item && typeof item.category === "string" ? item.category : ""} ${"topic" in item && typeof item.topic === "string" ? item.topic : ""}`)
      .reduce((score, topic) => score + (activeTopics.has(topic) ? 1 : 0), 0);
    const topicDifference = topicScore(right) - topicScore(left);
    if (topicDifference) return topicDifference;
    const followedDifference = Number(followedSources.includes(right.source)) - Number(followedSources.includes(left.source));
    if (followedDifference) return followedDifference;
    const timestamp = (value: string | null) => {
      const parsed = value ? Date.parse(value) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return timestamp(right.publishedAt) - timestamp(left.publishedAt);
  });
}

function parseTopicScores(value: string): TopicScores {
  try {
    const stored: unknown = JSON.parse(value);
    if (!stored || typeof stored !== "object") return {};
    return Object.fromEntries(
      TOPIC_OPTIONS.flatMap(({ id }) => {
        const score = (stored as Record<string, unknown>)[id];
        return typeof score === "number" && Number.isFinite(score) && score > 0
          ? [[id, score]]
          : [];
      }),
    ) as TopicScores;
  } catch {
    return {};
  }
}

function parseStoryEmbeddings(value: string): StoryEmbeddingMap {
  try {
    const stored: unknown = JSON.parse(value);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(
      Object.entries(stored as Record<string, unknown>)
        .filter((entry): entry is [string, number[]] =>
          typeof entry[0] === "string" &&
          Array.isArray(entry[1]) &&
          entry[1].length === EMBEDDING_DIMENSIONS &&
          entry[1].every((component) => typeof component === "number" && Number.isFinite(component)),
        )
        .slice(-MAX_STORY_EMBEDDINGS),
    );
  } catch {
    return {};
  }
}

function parseEngagements(value: string): EngagementMap {
  try {
    const stored: unknown = JSON.parse(value);
    if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
    return Object.fromEntries(
      Object.entries(stored as Record<string, unknown>).flatMap(([id, entry]) => {
        if (!entry || typeof entry !== "object") return [];
        const counts = entry as Record<string, unknown>;
        return [[id, {
          likes: typeof counts.likes === "number" ? Math.max(0, counts.likes) : 0,
          shares: typeof counts.shares === "number" ? Math.max(0, counts.shares) : 0,
          bookmarks: typeof counts.bookmarks === "number" ? Math.max(0, counts.bookmarks) : 0,
        }]];
      }),
    );
  } catch {
    return {};
  }
}

function readCachedNews(): NewsPayload | null {
  try {
    const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
    if (!raw) return null;
    const stored: unknown = JSON.parse(raw);
    if (!stored || typeof stored !== "object") return null;
    const record = stored as Record<string, unknown>;
    if (!Array.isArray(record.articles) || !Array.isArray(record.videos)) return null;
    return {
      articles: record.articles.filter(isArticle).map(sanitizeClusterMetadata),
      videos: record.videos.filter(isVideoStory).map(sanitizeClusterMetadata),
      activeSources: Array.isArray(record.activeSources)
        ? record.activeSources.filter((item): item is string => typeof item === "string")
        : [],
      activeVideoSources: Array.isArray(record.activeVideoSources)
        ? record.activeVideoSources.filter((item): item is string => typeof item === "string")
        : [],
      newsSourceNames: Array.isArray(record.newsSourceNames)
        ? record.newsSourceNames.filter((item): item is string => typeof item === "string")
        : NEWS_SOURCE_NAMES,
      videoSourceNames: Array.isArray(record.videoSourceNames)
        ? record.videoSourceNames.filter((item): item is string => typeof item === "string")
        : VIDEO_SOURCE_NAMES,
      newsFeedCount: typeof record.newsFeedCount === "number"
        ? record.newsFeedCount
        : NEWS_SOURCE_NAMES.length,
      videoFeedCount: typeof record.videoFeedCount === "number"
        ? record.videoFeedCount
        : VIDEO_SOURCE_NAMES.length,
      feedHealth: parseFeedHealth(record.feedHealth),
      errors: Array.isArray(record.errors)
        ? record.errors.filter((item): item is string => typeof item === "string")
        : [],
      updatedAt: typeof record.updatedAt === "string"
        ? record.updatedAt
        : new Date(0).toISOString(),
    };
  } catch {
    return null;
  }
}

function writeCachedNews(payload: NewsPayload): void {
  try {
    window.localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify({
      ...payload,
      articles: payload.articles.slice(0, 300),
      videos: payload.videos.slice(0, 200),
    }));
  } catch {
    // The service-worker cache remains available if browser storage is full or disabled.
  }
}

function usePersistentValue<T>(
  key: string,
  fallback: T,
  parse: (value: string) => T,
  serialize: (value: T) => string = (value) => String(value),
): readonly [T, (value: T) => boolean] {
  const subscribe = useCallback(
    (callback: () => void) => subscribeToStorage(key, callback),
    [key],
  );
  const getSnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, nullServerSnapshot);
  const value = useMemo(
    () => snapshot === null ? fallback : parse(snapshot),
    [fallback, parse, snapshot],
  );
  const update = useCallback((next: T) => {
    try {
      window.localStorage.setItem(key, serialize(next));
      window.dispatchEvent(new CustomEvent("tech-radar-storage", { detail: key }));
      return true;
    } catch {
      return false;
    }
  }, [key, serialize]);
  return [value, update] as const;
}

async function requestNews(signal: AbortSignal, refresh = false): Promise<NewsPayload> {
  const url = refresh ? `/api/news?refresh=1&_t=${Date.now()}` : "/api/news";
  const response = await fetch(url, {
    method: "GET",
    cache: refresh ? "no-store" : "default",
    signal,
  });
  const data = (await response.json()) as NewsPayload & { error?: string };
  if (!response.ok) throw new Error(data.error || `News request failed (${response.status}).`);
  return data;
}

function isArticle(value: unknown): value is Article {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.title === "string" &&
    typeof record.link === "string" &&
    typeof record.source === "string" &&
    typeof record.summary === "string"
  );
}

function truncate(value: string, length: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= length) return trimmed;
  const prefix = trimmed.slice(0, length - 1);
  const lastSpace = prefix.lastIndexOf(" ");
  const sentence = (lastSpace > 0 ? prefix.slice(0, lastSpace) : prefix).trimEnd();
  return `${sentence}…`;
}

function relativeTime(value: string | null): string {
  if (!value) return "Time not listed";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time not listed";
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1_440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1_440)}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isRecent(article: Article): boolean {
  if (!article.publishedAt) return false;
  const age = Date.now() - new Date(article.publishedAt).getTime();
  return age >= 0 && age < 6 * 60 * 60 * 1_000;
}

function readingEstimate(article: Article): string {
  const words = `${article.title} ${article.summary}`.trim().split(/\s+/).length;
  return `${Math.max(1, Math.ceil(words / 220))} min read`;
}

function sourceClass(source: string): string {
  return `source-${source.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`;
}

function CategoryGlyph({ category }: { category: Article["category"] }) {
  const Glyph =
    category === "Big Launches"
      ? Rocket
      : category === "Future Tech"
        ? Zap
        : category === "New AI Tools"
          ? Cpu
          : Sparkles;
  return <Glyph aria-hidden="true" size={28} strokeWidth={1.6} />;
}

function ArticleArtwork({ article }: { article: Article }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`article-art ${sourceClass(article.source)}`}>
      {article.image && !failed ? (
        <Image
          src={article.image}
          alt=""
          fill
          unoptimized
          sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"
          onError={() => setFailed(true)}
          className="art-image"
        />
      ) : (
        <div className="art-fallback" aria-hidden="true">
          <div className="art-orbit art-orbit-one" />
          <div className="art-orbit art-orbit-two" />
          <div className="art-icon"><CategoryGlyph category={article.category} /></div>
          <span className="art-source">{article.source}</span>
        </div>
      )}
      <div className="art-scrim" />
      <div className="art-overlay">
        <span className={`source-pill ${sourceClass(article.source)}`}>{article.source}</span>
        {isRecent(article) && <span className="new-pill"><i /> NEW · &lt;6h</span>}
      </div>
    </div>
  );
}

function ClusterSources({
  count,
  sources,
  primarySource,
  primaryLink,
}: {
  count?: number;
  sources?: StoryClusterSource[];
  primarySource: string;
  primaryLink: string;
}) {
  const alternatives = (Array.isArray(sources) ? sources : [])
    .filter(isStoryClusterSource)
    .filter((source) => source.source !== primarySource || source.link !== primaryLink);
  if (!count || count < 2 || !alternatives.length) return null;
  return (
    <details className="cluster-switcher">
      <summary><span>{count} sources</span> Compare coverage</summary>
      <div className="cluster-source-list">
        {alternatives.map((source) => (
          <a key={`${source.platform}:${source.source}:${source.link}`} href={source.link} target="_blank" rel="noopener noreferrer">
            <span>{source.source}</span>
            <small>{source.platform === "youtube" ? "YouTube" : "Publisher"}{source.publishedAt ? ` · ${relativeTime(source.publishedAt)}` : ""}</small>
            <ArrowUpRight size={14} />
          </a>
        ))}
      </div>
    </details>
  );
}

function KeyTakeaways({
  item,
  open,
  explanation,
  loading,
  error,
  onToggle,
}: {
  item: Article | VideoStory;
  open: boolean;
  explanation?: string;
  loading: boolean;
  error?: string;
  onToggle: () => void;
}) {
  return (
    <div className="key-takeaways">
      <button type="button" className="key-takeaways-toggle" aria-expanded={open} onClick={onToggle}>
        <Sparkles size={14} /> Key Takeaways
      </button>
      {open && (
        <div className="key-takeaways-content" aria-live="polite">
          {loading ? <p>Preparing a short summary…</p> : null}
          {error ? <p role="status">{error}</p> : null}
          {explanation ? <p>{explanation}</p> : null}
          {!loading && !error && !explanation ? (
            <p>Summary unavailable right now. The publisher preview remains available below.</p>
          ) : null}
          {item.summary ? <small>Publisher preview: {truncate(item.summary, 150)}</small> : null}
        </div>
      )}
    </div>
  );
}

function FeedHealthList({ feeds }: { feeds: FeedHealth[] }) {
  if (!feeds.length) return <p className="feed-health-empty">Feed diagnostics will appear after the first news scan.</p>;
  return (
    <div className="feed-health-list">
      {feeds.map((feed) => (
        <article className={`feed-health-row ${feed.status === "online" ? "feed-online" : "feed-error"}`} key={`${feed.kind}:${feed.source}`}>
          <span className="feed-health-indicator" aria-hidden="true" />
          <div className="feed-health-source">
            <strong>{feed.source}</strong>
            <span>{feed.kind === "video" ? "YouTube" : "RSS"} · {feed.status === "online" ? "Online" : "Error"}</span>
            {feed.error && <small>{truncate(feed.error, 180)}</small>}
          </div>
          <div className="feed-health-metrics">
            <strong>{feed.latencyMs} ms</strong>
            <span>{relativeTime(feed.lastSyncedAt)}</span>
          </div>
        </article>
      ))}
    </div>
  );
}

function ArticleCard({
  article,
  saved,
  liked,
  counts,
  speaking,
  feedback,
  reducedMotion,
  onSave,
  onLike,
  onExplain,
  onListen,
  onShare,
  onRead,
  onNotInterested,
}: {
  article: Article;
  saved: boolean;
  liked: boolean;
  counts: EngagementCounts;
  speaking: boolean;
  feedback: boolean;
  reducedMotion: boolean;
  onSave: () => void;
  onLike: () => void;
  onExplain: () => void;
  onListen: () => void;
  onShare: () => void;
  onRead: () => void;
  onNotInterested: () => void;
}) {
  return (
    <motion.article
      className="news-card"
      layout
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.34, ease: [0.2, 0.75, 0.25, 1] }}
    >
      <ArticleArtwork article={article} />
      <div className="news-card-body">
        <div className="card-kicker">
          <span>{article.category}</span>
          <span className="kicker-dot">·</span>
          <span>{relativeTime(article.publishedAt)}</span>
          <span className="kicker-dot">·</span>
          <span>{readingEstimate(article)}</span>
        </div>
        <span className="article-source-credit">Source: {article.source}</span>
        <h3 className="news-title">
          <button type="button" onClick={onRead}>
            {article.title}
          </button>
        </h3>
        <p className="news-summary">
          {article.summary
            ? truncate(article.summary, 150)
            : "Open the story for the full report and context."}
        </p>
        <a className="article-full-link" href={article.link} target="_blank" rel="noopener noreferrer" onClick={onRead}>
          Read Full Article on {article.source} <ArrowUpRight size={15} />
        </a>
        <ClusterSources
          count={article.clusterCount}
          sources={article.clusterSources}
          primarySource={article.source}
          primaryLink={article.link}
        />
        <div className="card-engagement" aria-label="Your local activity">
          <button className={liked ? "engagement-active" : ""} onClick={onLike} aria-pressed={liked} aria-label={liked ? "Unlike story" : "Like story"}>
            <Heart size={14} fill={liked ? "currentColor" : "none"} /> {counts.likes}
          </button>
          <span aria-label={`${counts.shares} shares`}><Share2 size={14} /> {counts.shares}</span>
          <span aria-label={`${counts.bookmarks} bookmarks`}><Bookmark size={14} /> {counts.bookmarks}</span>
        </div>
        <div className="card-actions">
          <button
            className={`action-button ${speaking ? "action-active" : ""}`}
            onClick={onListen}
            aria-label={`${speaking ? "Stop reading" : "Listen to"} ${article.title}`}
          >
            {speaking ? <Pause size={17} /> : <Headphones size={17} />}
            <span>{speaking ? "Pause" : "Listen"}</span>
          </button>
          <button className="action-button" onClick={onExplain} aria-label={`Explain simply: ${article.title}`}>
            <Sparkles size={16} />
            <span>Explain simply</span>
          </button>
          <button
            className="icon-action"
            onClick={onShare}
            aria-label={feedback ? "Link copied" : `Share ${article.title}`}
            title={feedback ? "Copied" : "Share story"}
          >
            {feedback ? <Check size={17} /> : <Share2 size={17} />}
          </button>
          <button
            className={`icon-action ${saved ? "saved-action" : ""}`}
            onClick={onSave}
            aria-label={saved ? `Remove ${article.title} from saved` : `Save ${article.title}`}
            title={saved ? "Remove from Saved" : "Save story"}
          >
            {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
          </button>
          <button className="icon-action dismiss-action" onClick={onNotInterested} aria-label={`Not interested in ${article.title}`} title="Not interested">
            <ThumbsDown size={17} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

function ArticleSkeleton({ index }: { index: number }) {
  return (
    <div className="skeleton-card" aria-hidden="true" style={{ animationDelay: `${index * 80}ms` }}>
      <div className="skeleton-art shimmer" />
      <div className="skeleton-lines">
        <div className="skeleton-line shimmer short" />
        <div className="skeleton-line shimmer" />
        <div className="skeleton-line shimmer" />
        <div className="skeleton-line shimmer medium" />
      </div>
    </div>
  );
}

function VideoCard({
  video,
  onPlay,
  counts,
  liked,
  saved,
  onLike,
  onSave,
  onShare,
  onNotInterested,
}: {
  video: VideoStory;
  onPlay: () => void;
  counts: EngagementCounts;
  liked: boolean;
  saved: boolean;
  onLike: () => void;
  onSave: () => void;
  onShare: () => void;
  onNotInterested?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <motion.article
      className="video-card"
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.32 }}
    >
      <button className="video-art" onClick={onPlay} aria-label={`Play ${video.title} by ${video.source}`}>
        {!failed ? (
          <Image
            src={video.thumbnail}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 700px) 100vw, 50vw"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="video-art-fallback"><Video size={34} /></span>
        )}
        <span className="video-play"><Play size={22} fill="currentColor" /></span>
        <span className="video-duration">VIDEO</span>
      </button>
      <div className="video-card-copy">
        <span className="video-channel-line">
          <ChannelAvatar
            source={video.source}
            image={video.channelAvatar}
          />
          <span className="video-channel-meta">
            <span className="video-source">{video.source}</span>
            <span className="video-source-time">{relativeTime(video.publishedAt)}</span>
          </span>
        </span>
        <button className="video-title video-title-button" onClick={onPlay}>{video.title}</button>
        {video.summary && <span className="video-summary">{truncate(video.summary, 120)}</span>}
        <span className="video-attribution">YouTube video · Source: {video.source}</span>
        <a className="video-youtube-link" href={video.link} target="_blank" rel="noopener noreferrer">
          Open on YouTube <ArrowUpRight size={14} />
        </a>
        <ClusterSources
          count={video.clusterCount}
          sources={video.clusterSources}
          primarySource={video.source}
          primaryLink={video.link}
        />
        <div className="card-engagement" aria-label="Your local activity">
          <button className={liked ? "engagement-active" : ""} onClick={onLike} aria-pressed={liked} aria-label={liked ? "Unlike video" : "Like video"}>
            <Heart size={14} fill={liked ? "currentColor" : "none"} /> {counts.likes}
          </button>
          <button className={saved ? "engagement-active" : ""} onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove video from saved" : "Save video"}>
            <Bookmark size={14} fill={saved ? "currentColor" : "none"} /> {counts.bookmarks}
          </button>
          <button onClick={onShare} aria-label={`Share ${video.title}`}><Share2 size={14} /> {counts.shares}</button>
        </div>
        {onNotInterested && (
          <button className="card-not-interested" onClick={onNotInterested}>
            <ThumbsDown size={14} /> Not interested
          </button>
        )}
      </div>
    </motion.article>
  );
}

function ChannelAvatar({ source, image }: { source: string; image?: string | null }) {
  const [failed, setFailed] = useState(false);
  const initials = source
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className={`channel-avatar ${sourceClass(source)}`} aria-hidden="true">
      {image && !failed ? <Image src={image} alt="" fill unoptimized sizes="38px" onError={() => setFailed(true)} /> : initials}
    </span>
  );
}

function sendYouTubeCommand(
  frame: HTMLIFrameElement | null,
  command: "mute" | "unMute" | "playVideo" | "pauseVideo",
): void {
  frame?.contentWindow?.postMessage(
    JSON.stringify({ event: "command", func: command, args: [] }),
    "https://www.youtube-nocookie.com",
  );
}

function TechShotsFeed({
  videos,
  initialVideoId,
  likedIds,
  savedIds,
  getCounts,
  onLike,
  onSave,
  onShare,
  onListen,
  onExplain,
  takeawayOpenId,
  takeawayExplanations,
  takeawayLoadingIds,
  takeawayErrors,
  onToggleTakeaways,
  onWatch,
  onQuickSkip,
  onExit,
}: {
  videos: VideoStory[];
  initialVideoId?: string | null;
  likedIds: Set<string>;
  savedIds: Set<string>;
  getCounts: (id: string) => EngagementCounts;
  onLike: (video: VideoStory) => void;
  onSave: (video: VideoStory) => void;
  onShare: (video: VideoStory) => void;
  onListen: (video: VideoStory) => void;
  onExplain: (video: VideoStory) => void;
  takeawayOpenId: string | null;
  takeawayExplanations: Record<string, string>;
  takeawayLoadingIds: Record<string, boolean>;
  takeawayErrors: Record<string, string>;
  onToggleTakeaways: (video: VideoStory) => void;
  onWatch: (video: VideoStory) => void;
  onQuickSkip: (video: VideoStory) => void;
  onExit: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const prefetchedMetadataRef = useRef(new Map<string, Pick<VideoStory, "videoId" | "title" | "source" | "publishedAt" | "link">>());
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (initialVideoId && videos.some((video) => video.id === initialVideoId)) return initialVideoId;
    return videos[0]?.id ?? null;
  });
  const [unmutedId, setUnmutedId] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const playerReadyIdRef = useRef<string | null>(null);
  const unmutedIdRef = useRef<string | null>(null);
  const activeStartedAtRef = useRef(0);
  const reportedActiveIdRef = useRef<string | null>(null);
  const activeIndex = videos.findIndex((video) => video.id === activeId);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !videos.length) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-reel-id]"));
    if (!("IntersectionObserver" in window)) {
      activeIdRef.current = videos[0].id;
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const mostVisible = entries
          .filter((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.7)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
        if (mostVisible) {
          const nextId = (mostVisible.target as HTMLElement).dataset.reelId ?? null;
          if (activeIdRef.current !== nextId) {
            const previousId = activeIdRef.current;
            const previousVideo = videos.find((video) => video.id === previousId);
            if (
              previousVideo &&
              activeStartedAtRef.current > 0 &&
              Date.now() - activeStartedAtRef.current < 2_000
            ) {
              onQuickSkip(previousVideo);
            }
            activeStartedAtRef.current = Date.now();
            if (activeIdRef.current && playerReadyIdRef.current === activeIdRef.current) {
              sendYouTubeCommand(iframeRef.current, "pauseVideo");
            }
            unmutedIdRef.current = null;
            setUnmutedId(null);
          }
          activeIdRef.current = nextId;
          setActiveId(nextId);
        } else if (activeIdRef.current && entries.some(
          (entry) => entry.target === nodes.find((node) => node.dataset.reelId === activeIdRef.current),
        )) {
          const previousVideo = videos.find((video) => video.id === activeIdRef.current);
          if (
            previousVideo &&
            activeStartedAtRef.current > 0 &&
            Date.now() - activeStartedAtRef.current < 2_000
          ) {
            onQuickSkip(previousVideo);
          }
          if (playerReadyIdRef.current === activeIdRef.current) {
            sendYouTubeCommand(iframeRef.current, "pauseVideo");
          }
          activeIdRef.current = null;
          playerReadyIdRef.current = null;
          setActiveId(null);
        }
      },
      { root, threshold: 0.7 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [onQuickSkip, videos]);

  useEffect(() => {
    if (!activeId) return;
    const currentIndex = videos.findIndex((video) => video.id === activeId);
    const nextVideo = videos[currentIndex + 1];
    if (!nextVideo) return;
    prefetchedMetadataRef.current.set(nextVideo.id, {
      videoId: nextVideo.videoId,
      title: nextVideo.title,
      source: nextVideo.source,
      publishedAt: nextVideo.publishedAt,
      link: nextVideo.link,
    });
    const thumbnailWarmup = new window.Image();
    thumbnailWarmup.src = nextVideo.thumbnail;
  }, [activeId, videos]);

  useEffect(() => () => {
    if (playerReadyIdRef.current && playerReadyIdRef.current === activeIdRef.current) {
      sendYouTubeCommand(iframeRef.current, "pauseVideo");
    }
  }, []);

  useEffect(() => {
    if (!activeId) {
      reportedActiveIdRef.current = null;
      return;
    }
    if (reportedActiveIdRef.current === activeId) return;
    const activeVideo = videos.find((video) => video.id === activeId);
    if (activeVideo) {
      reportedActiveIdRef.current = activeId;
      const warmedMetadata = prefetchedMetadataRef.current.get(activeVideo.id);
      onWatch(warmedMetadata ? { ...activeVideo, ...warmedMetadata } : activeVideo);
    }
  }, [activeId, onWatch, videos]);

  useEffect(() => {
    if (!initialVideoId || !rootRef.current) return;
    const target = rootRef.current.querySelector<HTMLElement>(`[data-reel-id="${CSS.escape(initialVideoId)}"]`);
    target?.scrollIntoView({ block: "start", behavior: "auto" });
  }, [initialVideoId]);

  return (
    <div className="tech-shots-screen" ref={rootRef} aria-label="Tech Shots">
      <link rel="preconnect" href="https://www.youtube-nocookie.com" />
      <button className="tech-shots-exit" onClick={onExit} aria-label="Back to home">
        <X size={21} strokeWidth={2} /> <span>Tech Shots</span>
      </button>
      {videos.map((video) => {
        const active = activeId === video.id;
        const counts = getCounts(video.id);
        const videoIndex = videos.findIndex((item) => item.id === video.id);
        return (
          <article className="reel-item" key={video.id} data-reel-id={video.id}>
            <div className="reel-stage">
            {active ? (
              <iframe
                ref={iframeRef}
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.videoId)}?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1`}
                title={`${video.title} — ${video.source}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => {
                  if (!iframeRef.current) return;
                  playerReadyIdRef.current = video.id;
                  sendYouTubeCommand(iframeRef.current, unmutedIdRef.current === video.id ? "unMute" : "mute");
                  sendYouTubeCommand(iframeRef.current, "playVideo");
                }}
                allowFullScreen
              />
            ) : (
              <div className="reel-poster" aria-hidden="true">
                <Image
                  src={video.thumbnail}
                  alt=""
                  fill
                  unoptimized
                  sizes="100vw"
                  priority={Math.abs(videoIndex - activeIndex) <= 1}
                />
              </div>
            )}
            <div className="reel-copy-scrim" aria-hidden="true" />
            <div className="reel-caption">
              <div className="reel-channel">
                <ChannelAvatar source={video.source} image={video.channelAvatar} />
                <strong>YouTube · {video.source}</strong>
                <span className="reel-new-pill">NEW</span>
              </div>
              <h2>{video.title}</h2>
              <p>{relativeTime(video.publishedAt)}{video.summary ? ` · ${truncate(video.summary, 120)}` : ""}</p>
              <a className="reel-youtube-link" href={video.link} target="_blank" rel="noopener noreferrer">
                Open on YouTube ↗
              </a>
              <ClusterSources
                count={video.clusterCount}
                sources={video.clusterSources}
                primarySource={video.source}
                primaryLink={video.link}
              />
              <KeyTakeaways
                item={video}
                open={takeawayOpenId === video.id}
                explanation={takeawayExplanations[`takeaways:${video.id}`]}
                loading={Boolean(takeawayLoadingIds[video.id])}
                error={takeawayErrors[video.id]}
                onToggle={() => onToggleTakeaways(video)}
              />
            </div>
            {active && (
              <button
                className="reel-mute-toggle"
                onClick={() => {
                  const shouldUnmute = unmutedIdRef.current !== video.id;
                  if (playerReadyIdRef.current === video.id) {
                    sendYouTubeCommand(iframeRef.current, shouldUnmute ? "unMute" : "mute");
                    if (shouldUnmute) sendYouTubeCommand(iframeRef.current, "playVideo");
                  }
                  unmutedIdRef.current = shouldUnmute ? video.id : null;
                  setUnmutedId(shouldUnmute ? video.id : null);
                }}
                aria-label={unmutedId === video.id ? "Mute video" : "Unmute video"}
                title={unmutedId === video.id ? "Mute video" : "Unmute video"}
              >
                {unmutedId === video.id ? <Volume2 size={20} /> : <VolumeX size={20} />}
              </button>
            )}
            <div className="reel-action-rail" aria-label="Video actions">
              <motion.button
                whileTap={{ scale: 0.78 }}
                onClick={() => onLike(video)}
                aria-label={likedIds.has(video.id) ? "Unlike video" : "Like video"}
                aria-pressed={likedIds.has(video.id)}
              >
                <Heart size={25} strokeWidth={2} fill={likedIds.has(video.id) ? "currentColor" : "none"} />
                <span>{counts.likes} · {likedIds.has(video.id) ? "Liked" : "Like"}</span>
              </motion.button>
              <button onClick={() => onSave(video)} aria-label={savedIds.has(video.id) ? "Remove saved video" : "Save video"} aria-pressed={savedIds.has(video.id)}>
                {savedIds.has(video.id) ? <BookmarkCheck size={24} /> : <Bookmark size={24} />}
                <span>{counts.bookmarks} · {savedIds.has(video.id) ? "Saved" : "Save"}</span>
              </button>
              <button onClick={() => onExplain(video)} aria-label="Create an AI summary"><Sparkles size={24} /><span>AI Summary</span></button>
              <button onClick={() => onShare(video)} aria-label="Share video"><Share2 size={24} /><span>{counts.shares} · Share</span></button>
              <a href={video.link} target="_blank" rel="noopener noreferrer" aria-label="Open on YouTube">
                <CirclePlay size={24} /><span>Open on YouTube</span>
              </a>
              <button onClick={() => onListen(video)} aria-label="Listen to video title"><Headphones size={24} /><span>Listen</span></button>
            </div>
            </div>
          </article>
        );
      })}
      {!videos.length && <div className="tech-shots-empty">No videos are available right now.</div>}
    </div>
  );
}

function ExplainSheet({
  article,
  language,
  explanation,
  loading,
  error,
  onLanguage,
  onClose,
  onRetry,
}: {
  article: Article;
  language: ExplanationLanguage;
  explanation: string | null;
  loading: boolean;
  error: string | null;
  onLanguage: (language: ExplanationLanguage) => void;
  onClose: () => void;
  onRetry: () => void;
}) {
  const lines = explanation
    ? explanation.split(/\n+/).map((line) => line.replace(/^\s*[-*•\d.)]+\s*/, "").trim()).filter(Boolean)
    : [];
  const isVideo = article.id.startsWith("video:");
  return (
    <AnimatePresence>
      <motion.div
        className="sheet-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.section
          className="explain-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="explain-title"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 32, stiffness: 310 }}
          onClick={(event) => event.stopPropagation()}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 110) onClose();
          }}
        >
          <div className="modal-grabber" aria-hidden="true" />
          <div className="sheet-header">
            <div className="sheet-symbol"><Sparkles size={19} /></div>
            <button className="icon-action close-action" onClick={onClose} aria-label="Close explanation">
              <X size={20} />
            </button>
          </div>
          <p className="modal-eyebrow">PLAIN-ENGLISH AI TRANSLATOR</p>
          <h2 id="explain-title">The story, made simple.</h2>
          <p className="sheet-story-title">{article.title}</p>
          <div className="explain-source-attribution">
            <span>Source: {article.source}{isVideo ? " · YouTube" : ""}</span>
            <a href={article.link} target="_blank" rel="noopener noreferrer">
              {isVideo ? "Open on YouTube" : `Read Full Article on ${article.source}`} <ArrowUpRight size={14} />
            </a>
          </div>
          <p className="ai-summary-label">AI Summary (Generated from RSS headline &amp; snippet)</p>
          <div className="language-toggle" role="group" aria-label="Explanation language">
            <button
              className={language === "en" ? "language-active" : ""}
              onClick={() => onLanguage("en")}
              aria-pressed={language === "en"}
            >
              English
            </button>
            <button
              className={language === "hi" ? "language-active" : ""}
              onClick={() => onLanguage("hi")}
              aria-pressed={language === "hi"}
            >
              हिन्दी / Hinglish
            </button>
          </div>
          <div className="explanation-content" aria-live="polite">
            {loading ? (
              <div className="explanation-loading">
                <LoaderCircle className="spin" size={22} />
                <span>Finding the clearest way to explain this…</span>
              </div>
            ) : error ? (
              <div className="explanation-error" role="alert">
                <p>{error}</p>
                <button className="button-secondary" onClick={onRetry}>Try again</button>
              </div>
            ) : explanation ? (
              <ul className="explanation-list">
                {lines.map((line, index) => (
                  <li key={`${article.id}-${language}-${index}`}>
                    <span className="explanation-bullet">{index + 1}</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sheet-hint">Choose a language to create a short, beginner-friendly explanation.</p>
            )}
          </div>
          <p className="sheet-footnote"><Languages size={14} /> Powered by Gemini · your story stays private</p>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}

function LegalDialog({
  onClose,
  newsSources,
  videoSources,
}: {
  onClose: () => void;
  newsSources: string[];
  videoSources: string[];
}) {
  return (
    <AnimatePresence>
      <motion.div
        className="modal-backdrop legal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.section
          className="legal-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-dialog-title"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="legal-dialog-header">
            <div className="legal-dialog-icon"><ShieldCheck size={21} /></div>
            <button className="icon-action close-action" onClick={onClose} aria-label="Close Legal, Sources & Privacy">
              <X size={20} />
            </button>
          </div>
          <p className="modal-eyebrow">ABOUT TECHTUBE</p>
          <h2 id="legal-dialog-title">Legal, Sources &amp; Privacy</h2>
          <div className="legal-dialog-content">
            <section>
              <h3><CirclePlay size={17} /> Independent aggregator</h3>
              <p>TechTube is an independent technology discovery aggregator that indexes public RSS feeds and displays official YouTube embeds. TechTube is not affiliated with YouTube, Google, Meta, or any of the publishers listed here.</p>
            </section>
            <section>
              <h3><Copyright size={17} /> Copyright &amp; takedowns</h3>
              <p>All articles, headlines, thumbnails, videos, and trademarks belong to their respective owners. TechTube links to original publishers and uses RSS snippets for discovery; it does not host full articles or video files.</p>
              <p>For a content removal or takedown request, email <a href="mailto:support@techtube.app?subject=Content%20removal%20request">support@techtube.app</a>.</p>
            </section>
            <section>
              <h3><ShieldCheck size={17} /> Privacy</h3>
              <p>Cached headlines, bookmarks, likes, watch history, reading streak, topic preferences, recommendation activity, review links, local profile, engagement counters, and any optional Gemini API key you enter are stored in this browser&apos;s localStorage. TechTube does not use third-party advertising or ad-tracking tools. If you request an AI explanation or embedding, story text is sent to Gemini; if server-side speech is configured, narration text is sent to Azure Speech. Browser speech works offline.</p>
            </section>
            <section>
              <h3><Radio size={17} /> Sources</h3>
              <p className="legal-source-list"><strong>News:</strong> {newsSources.join(", ")}.</p>
              <p className="legal-source-list"><strong>Video:</strong> {videoSources.join(", ")} via official YouTube embeds.</p>
            </section>
          </div>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}

export default function TechTubeApp() {
  const reduceMotion = useReducedMotion();
  const {
    user,
    ready: authReady,
    usesLocalFallback,
    signInWithEmail,
    signInWithGoogle,
    signOut,
    syncProfile,
  } = useAuth();
  const profileId = user?.id ?? null;
  const [payload, setPayload] = useState<NewsPayload | null>(null);
  const payloadRef = useRef<NewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedShuffleSeed, setFeedShuffleSeed] = useState(0);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const [theme, persistTheme] = usePersistentValue(STORAGE_KEYS.theme, "dark", parseTheme);
  const [textScale, persistTextScale] = usePersistentValue(STORAGE_KEYS.textScale, "normal", parseTextScale);
  const [sidebarCollapsed, persistSidebarCollapsed] = usePersistentValue(STORAGE_KEYS.sidebarCollapsed, false, (value) => value === "true");
  const [followedSources, persistFollowedSources] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.followedSources, profileId), [] as string[], parseStringArray, JSON.stringify);
  const [dismissedItems, persistDismissedItems] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.dismissedItems, profileId), [] as string[], parseStringArray, JSON.stringify);
  const [downgradedSources, persistDowngradedSources] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.downgradedSources, profileId), {} as SourcePenalties, parseSourcePenalties, JSON.stringify);
  const [recentSearches, persistRecentSearches] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.recentSearches, profileId), [] as string[], (value) => dedupeRecentSearches(parseStringArray(value)), JSON.stringify);
  const [readArticleIds, persistReadArticleIds] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.readArticles, profileId), [] as string[], parseStringArray, JSON.stringify);
  const [bookmarks, persistBookmarks] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.bookmarks, profileId), EMPTY_ARTICLES, parseBookmarks, JSON.stringify);
  const [savedVideos, persistSavedVideos] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.savedVideos, profileId), [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [likedVideos, persistLikedVideos] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.likedVideos, profileId), [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [likedArticles, persistLikedArticles] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.likedArticles, profileId), [] as string[], parseStringArray, JSON.stringify);
  const [watchHistory, persistWatchHistory] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.watchHistory, profileId), [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [geminiKey, persistGeminiKey] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.geminiKey, profileId), "", (value) => value);
  const [interests, persistInterests] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.interests, profileId), EMPTY_TOPIC_SCORES, parseTopicScores, JSON.stringify);
  const [onboardingComplete, persistOnboardingComplete] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.onboarding, profileId), false, (value) => value === "true");
  const [engagements, persistEngagements] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.engagements, profileId), EMPTY_ENGAGEMENTS, parseEngagements, JSON.stringify);
  const [readDays, persistReadDays] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.readDays, profileId), [] as string[], parseStringArray, JSON.stringify);
  const [behaviorEvents, persistBehaviorEvents] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.behaviorEvents, profileId), [] as BehaviorEvent[], parseBehaviorEvents, JSON.stringify);
  const [reviewLinks, persistReviewLinks] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.reviewLinks, profileId), [] as string[], (value) => parseStringArray(value).slice(0, 20), JSON.stringify);
  const [storyEmbeddings, persistStoryEmbeddings] = usePersistentValue(scopedProfileKey(STORAGE_KEYS.storyEmbeddings, profileId), EMPTY_STORY_EMBEDDINGS, parseStoryEmbeddings, JSON.stringify);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("home");
  const [activeTab, setActiveTab] = useState<NewsTab>("All");
  const [feedMode, setFeedMode] = useState<FeedMode>("latest");
  const [authOpen, setAuthOpen] = useState(false);
  const [authDestination, setAuthDestination] = useState<"profile" | "stay">("profile");
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingSelection, setOnboardingSelection] = useState<Set<TopicId>>(() => new Set());
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("All sources");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [reviewLink, setReviewLink] = useState("");
  const [visibleCount, setVisibleCount] = useState(18);
  const [selectedVideo, setSelectedVideo] = useState<VideoStory | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const openedStoryRef = useRef<{ id: string; story: Article | VideoStory; startedAt: number } | null>(null);
  const [techShotsStartId, setTechShotsStartId] = useState<string | null>(null);
  const [explainTarget, setExplainTarget] = useState<Article | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [takeawayOpenId, setTakeawayOpenId] = useState<string | null>(null);
  const [takeawayLoadingIds, setTakeawayLoadingIds] = useState<Record<string, boolean>>({});
  const [takeawayErrors, setTakeawayErrors] = useState<Record<string, string>>({});
  const [speechRate, persistSpeechRate] = usePersistentValue(STORAGE_KEYS.speechRate, 0.98, parseSpeechRate);
  const [speechVoiceUri, persistSpeechVoiceUri] = usePersistentValue(STORAGE_KEYS.speechVoice, "", (value) => value);
  const [speechVoices, setSpeechVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechLabel, setSpeechLabel] = useState("Reading story");
  const [explainLanguage, persistExplainLanguage] = usePersistentValue(STORAGE_KEYS.explainLanguage, "en", parseExplanationLanguage);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [pwaError, setPwaError] = useState<string | null>(null);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechSessionRef = useRef<SpeechSession | null>(null);
  const activeSpeechVoiceRef = useRef<string | null>(null);
  const serverAudioRef = useRef<HTMLAudioElement | null>(null);
  const serverAudioUrlRef = useRef<string | null>(null);
  const briefingQueueRef = useRef<{ items: Article[]; index: number } | null>(null);
  const advanceBriefingRef = useRef<(completedId?: string) => void>(() => undefined);
  const playBriefingItemRef = useRef<(index: number) => void>(() => undefined);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastRefreshAtRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const seenStorageKey = `techtube:seen:${profileId ?? "guest"}`;
  const behaviorEventsRef = useRef(behaviorEvents);
  behaviorEventsRef.current = behaviorEvents;
  const storyEmbeddingsRef = useRef(storyEmbeddings);
  storyEmbeddingsRef.current = storyEmbeddings;
  const embeddingRequestsRef = useRef(new Set<string>());
  const takeawayRequestsRef = useRef(new Set<string>());

  const showToast = useCallback((message: string, action?: ToastAction) => {
    setToastMessage(message);
    setToastAction(action ?? null);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      setToastAction(null);
    }, action ? 5_000 : 2_500);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.sessionStorage.getItem(seenStorageKey);
        setSeenIds(stored ? parseStringArray(stored) : []);
      } catch {
        setSeenIds([]);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [seenStorageKey]);

  const markSeen = useCallback((id: string) => {
    setSeenIds((current) => {
      if (current.includes(id)) return current;
      const next = [id, ...current].slice(0, 500);
      try {
        window.sessionStorage.setItem(seenStorageKey, JSON.stringify(next));
      } catch {
        // The current view still ranks correctly if session storage is unavailable.
      }
      return next;
    });
  }, [seenStorageKey]);

  const recordBehaviorEvent = useCallback((type: BehaviorEventType, item: Article | VideoStory) => {
    const now = Date.now();
    if (
      type === "dwell_qualified" &&
      behaviorEventsRef.current.some((event) =>
        event.type === type &&
        event.contentId === item.id &&
        now - event.occurredAt < 24 * 60 * 60 * 1000,
      )
    ) return null;
    const event: BehaviorEvent = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `event-${now}-${Math.random().toString(36).slice(2, 10)}`,
      type,
      contentId: item.id,
      source: item.source,
      topics: getTopicsForText(`${item.title} ${item.summary} ${item.topic ?? ""}`),
      occurredAt: now,
    };
    const next = appendBehaviorEvent(behaviorEventsRef.current, event);
    if (!persistBehaviorEvents(next)) {
      setStorageWarning("Recommendation activity could not be saved in this browser.");
      return null;
    }
    behaviorEventsRef.current = next;
    return event.id;
  }, [persistBehaviorEvents]);

  useEffect(() => {
    const story = section === "read"
      ? selectedArticle
      : section === "watch" ? selectedVideo : null;
    if (!story) return;
    const openedStory = { id: story.id, story, startedAt: Date.now() };
    openedStoryRef.current = openedStory;
    return () => {
      if (openedStoryRef.current?.id === openedStory.id && Date.now() - openedStory.startedAt < 2_000) {
        recordBehaviorEvent("quick_skip", openedStory.story);
      }
      if (openedStoryRef.current?.id === openedStory.id) openedStoryRef.current = null;
    };
  }, [recordBehaviorEvent, section, selectedArticle, selectedVideo]);

  const selectedVoice = useMemo(
    () => chooseNarrationVoice(speechVoices, speechVoiceUri),
    [speechVoiceUri, speechVoices],
  );

  const loadNews = useCallback(async (manual = false) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    if (manual) setRefreshing(true);
    setLoadError(null);
    if (!manual) setLoading(true);
    try {
      const fresh = await requestNews(controller.signal, manual);
      const previous = payloadRef.current;
      const previousIds = new Set([
        ...(previous?.articles.map((item) => item.id) ?? []),
        ...(previous?.videos.map((item) => item.id) ?? []),
      ]);
      const newCount = [
        ...fresh.articles.map((item) => item.id),
        ...fresh.videos.map((item) => item.id),
      ].filter((id) => !previousIds.has(id)).length;
      payloadRef.current = fresh;
      setPayload(fresh);
      writeCachedNews(fresh);
      setOffline(!navigator.onLine);
      lastRefreshAtRef.current = Date.now();
      if (manual) {
        setFeedShuffleSeed(Date.now());
        showToast(newCount
          ? `Updated • ${newCount} new stories`
          : "You're caught up • feed reshuffled");
      }
    } catch (error) {
      const cached = readCachedNews();
      if (cached) {
        payloadRef.current = cached;
        setPayload(cached);
        setOffline(!navigator.onLine);
        setLoadError(navigator.onLine
          ? error instanceof Error ? error.message : "The latest refresh failed. Showing your cached stories."
          : null);
      } else if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        setLoadError("The news scan took too long. Try refreshing again.");
      } else {
        setLoadError(error instanceof Error ? error.message : "The news scan failed.");
      }
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    lastRefreshAtRef.current = Date.now();
    const cached = readCachedNews();
    if (cached) window.setTimeout(() => {
      if (active) {
        payloadRef.current ??= cached;
        setPayload((current) => current ?? cached);
      }
    }, 0);
    window.setTimeout(() => {
      if (active) setOffline(!navigator.onLine);
    }, 0);
    void requestNews(controller.signal, true)
      .then((data) => {
        if (!active) return;
        setLoadError(null);
        payloadRef.current = data;
        setPayload(data);
        writeCachedNews(data);
        setOffline(!navigator.onLine);
        lastRefreshAtRef.current = Date.now();
        setFeedShuffleSeed(Date.now());
      })
      .catch((error: unknown) => {
        if (!active) return;
        const fallback = cached ?? readCachedNews();
        if (fallback) {
          payloadRef.current = fallback;
          setPayload(fallback);
          setOffline(!navigator.onLine);
          setLoadError(navigator.onLine
            ? error instanceof Error ? error.message : "The latest feed refresh failed."
            : null);
          return;
        }
        setLoadError(
          controller.signal.aborted
            ? "The news scan took too long. Try refreshing again."
            : error instanceof Error ? error.message : "The news scan failed.",
        );
      })
      .finally(() => {
        if (!active) return;
        window.clearTimeout(timer);
        setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const refreshWhenReturning = () => {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine &&
        Date.now() - lastRefreshAtRef.current >= 5 * 60_000
      ) {
        lastRefreshAtRef.current = Date.now();
        void loadNews(true);
      }
    };
    document.addEventListener("visibilitychange", refreshWhenReturning);
    return () => document.removeEventListener("visibilitychange", refreshWhenReturning);
  }, [loadNews]);

  useEffect(() => {
    if (!authReady || onboardingComplete) return;
    const timer = window.setTimeout(() => setOnboardingOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [authReady, onboardingComplete]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        migrateLegacyProfileData(profileId);
      } catch {
        setStorageWarning("Some previous local data could not be moved into this profile.");
      }
    });
    return () => {
      active = false;
    };
  }, [authReady, profileId]);

  useEffect(() => {
    const goOnline = () => {
      setOffline(false);
      showToast("Back online");
      void loadNews(true);
    };
    const goOffline = () => {
      setOffline(true);
      showToast("Offline — showing cached stories");
    };
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [loadNews, showToast]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const updateVoices = () => setSpeechVoices(rankNarrationVoices(window.speechSynthesis.getVoices()));
    updateVoices();
    window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      setPwaError("Could not enable offline support. TechTube still works online.");
    });
  }, []);

  useEffect(() => {
    if (!explainTarget && !selectedVideo && !legalOpen && !authOpen && !onboardingOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    document.body.style.overflow = "hidden";
    const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
    const focusable = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    focusable()[0]?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExplainTarget(null);
        setSelectedVideo(null);
        setLegalOpen(false);
        setAuthOpen(false);
        setOnboardingOpen(false);
      } else if (event.key === "Tab") {
        const elements = focusable();
        if (!elements.length) return;
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [authOpen, explainTarget, legalOpen, onboardingOpen, selectedVideo]);

  useEffect(() => () => {
    speechRef.current = null;
    speechSessionRef.current = null;
    activeSpeechVoiceRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const articles = payload?.articles ?? EMPTY_ARTICLES;
  const videos = payload?.videos ?? EMPTY_VIDEOS;
  const savedIds = useMemo(() => new Set(bookmarks.map((article) => article.id)), [bookmarks]);
  const likedArticleSet = useMemo(() => new Set(likedArticles), [likedArticles]);
  const savedVideoSet = useMemo(() => new Set(savedVideos.map((video) => video.id)), [savedVideos]);
  const likedVideoSet = useMemo(() => new Set(likedVideos.map((video) => video.id)), [likedVideos]);
  const readingStreak = useMemo(() => {
    const savedDays = new Set(readDays);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    let streak = 0;
    while (savedDays.has(today.toISOString().slice(0, 10))) {
      streak += 1;
      today.setUTCDate(today.getUTCDate() - 1);
    }
    return streak;
  }, [readDays]);
  const videoActivity = useMemo(
    () => [...new Map(
      [...watchHistory, ...likedVideos, ...savedVideos].map((video) => [video.id, video]),
    ).values()],
    [likedVideos, savedVideos, watchHistory],
  );
  const behaviorProfile = useMemo(
    () => deriveBehaviorProfile(behaviorEvents),
    [behaviorEvents],
  );
  const tasteEmbedding = useMemo(
    () => deriveTasteEmbedding(behaviorEvents, storyEmbeddings),
    [behaviorEvents, storyEmbeddings],
  );
  const effectiveInterests = useMemo(() => {
    const combined = { ...interests };
    Object.entries(behaviorProfile.topicScores).forEach(([topic, score]) => {
      if (score !== undefined) {
        const key = topic as TopicId;
        combined[key] = (combined[key] ?? 0) + score;
      }
    });
    return combined;
  }, [behaviorProfile.topicScores, interests]);
  const configuredNewsSources = payload?.newsSourceNames ?? NEWS_SOURCE_NAMES;
  const configuredVideoSources = payload?.videoSourceNames ?? VIDEO_SOURCE_NAMES;
  const seenIdSet = useMemo(() => new Set(seenIds), [seenIds]);
  const freshArticles = useMemo(
    () => articles.filter(isRecent),
    [articles],
  );
  const eligibleArticles = articles.filter((article) => !dismissedItems.includes(article.id));
  const eligibleFreshArticles = freshArticles.filter((article) => !dismissedItems.includes(article.id));
  const topArticles = primaryClusterItems(
    eligibleFreshArticles.length ? eligibleFreshArticles : eligibleArticles,
  ).slice(0, eligibleFreshArticles.length ? 8 : 5);
  const availableSources = useMemo(
    () => Array.from(new Set([
      ...(payload?.activeSources ?? []),
      ...(payload?.activeVideoSources ?? []),
      ...configuredNewsSources,
      ...configuredVideoSources,
    ])),
    [configuredNewsSources, configuredVideoSources, payload?.activeSources, payload?.activeVideoSources],
  );
  const feedHealth = payload?.feedHealth ?? [];
  const onlineFeedCount = feedHealth.filter((feed) => feed.status === "online").length;

  const visibleArticles = useMemo(() => {
    let list = section === "saved" ? [...bookmarks] : [...articles];
    list = list.filter((article) => !dismissedItems.includes(article.id));
    if (section === "saved") {
      list = [...bookmarks];
    } else if (activeTab === "Videos") {
      list = [];
    } else if (activeTab === "AI Tools") {
      list = list.filter((article) => article.category === "New AI Tools");
    } else if (activeTab !== "All") {
      list = list.filter((article) => article.category === activeTab);
    }
    if (sourceFilter !== "All sources") {
      list = list.filter((article) => article.source === sourceFilter);
    }
    const needle = search.trim().toLowerCase();
    if (needle) {
      list = list.filter((article) =>
        `${article.title} ${article.summary} ${article.source} ${article.topic ?? ""}`.toLowerCase().includes(needle),
      );
    }
    const ranked = rankByTopicAffinity(list, effectiveInterests, feedMode, sortOrder, downgradedSources, {
      seenIds: seenIdSet,
      shuffleSeed: feedShuffleSeed,
      behaviorProfile,
      tasteEmbedding: tasteEmbedding ?? undefined,
      storyEmbeddings,
    });
    return diversifyFeed(ranked, seenIdSet, behaviorProfile.sourceTrust);
  }, [activeTab, articles, behaviorProfile, bookmarks, dismissedItems, downgradedSources, effectiveInterests, feedMode, feedShuffleSeed, search, section, seenIdSet, sortOrder, sourceFilter, storyEmbeddings, tasteEmbedding]);
  const visibleVideos = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const filtered = [...videos]
      .filter((video) => !dismissedItems.includes(video.id))
      .filter((video) => sourceFilter === "All sources" || video.source === sourceFilter)
      .filter((video) => !needle || `${video.title} ${video.summary} ${video.source} ${video.topic ?? ""}`.toLowerCase().includes(needle));
    const ranked = rankByTopicAffinity(filtered, effectiveInterests, feedMode, sortOrder, downgradedSources, {
      seenIds: seenIdSet,
      shuffleSeed: feedShuffleSeed,
      behaviorProfile,
      tasteEmbedding: tasteEmbedding ?? undefined,
      storyEmbeddings,
    });
    return diversifyFeed(ranked, seenIdSet, behaviorProfile.sourceTrust);
  }, [behaviorProfile, dismissedItems, downgradedSources, effectiveInterests, feedMode, feedShuffleSeed, search, seenIdSet, sortOrder, sourceFilter, storyEmbeddings, tasteEmbedding, videos]);
  const homeArticles = useMemo(
    () => section === "home" ? primaryClusterItems(visibleArticles) : visibleArticles,
    [section, visibleArticles],
  );
  const homeVideos = useMemo(
    () => section === "home" ? primaryClusterItems(visibleVideos) : visibleVideos,
    [section, visibleVideos],
  );
  const creatorPicks = useMemo(() => {
    const articleClusters = new Set(homeArticles.flatMap((article) => article.clusterId ? [article.clusterId] : []));
    return homeVideos.filter((video) => !video.clusterId || !articleClusters.has(video.clusterId));
  }, [homeArticles, homeVideos]);
  const completedUpNextIds = useMemo(
    () => new Set([...watchHistory.map((video) => video.id), ...readArticleIds]),
    [readArticleIds, watchHistory],
  );
  const activeQueueStory = selectedVideo ?? selectedArticle;
  const upNextItems = useMemo(() => {
    if (!activeQueueStory) return [];
    return primaryClusterItems(rankUpNext(
      [...videos, ...articles].filter((item) =>
        item.id !== activeQueueStory.id && !dismissedItems.includes(item.id),
      ),
      `${activeQueueStory.title} ${activeQueueStory.summary} ${"category" in activeQueueStory ? activeQueueStory.category : ""} ${"topic" in activeQueueStory ? activeQueueStory.topic ?? "" : ""}`,
      completedUpNextIds,
      followedSources,
    )).slice(0, 8);
  }, [activeQueueStory, articles, completedUpNextIds, dismissedItems, followedSources, videos]);
  const renderUpNext = (item: Article | VideoStory) => isVideoStory(item) ? (
    <button key={`video:${item.id}`} className="up-next-item" onClick={() => openVideo(item)}>
      <span className="up-next-thumb"><Image src={item.thumbnail} alt="" fill unoptimized sizes="160px" /><CirclePlay size={22} /></span>
      <span><strong>{item.title}</strong><small>{item.source} · {relativeTime(item.publishedAt)}{followedSources.includes(item.source) ? " · Following" : ""}</small></span>
    </button>
  ) : (
    <button key={`article:${item.id}`} className="up-next-item" onClick={() => openArticle(item)}>
      <span className="up-next-thumb up-next-article-thumb">{item.image ? <Image src={item.image} alt="" fill unoptimized sizes="160px" /> : <CategoryGlyph category={item.category} />}</span>
      <span><strong>{item.title}</strong><small>{item.source} · {relativeTime(item.publishedAt)}{followedSources.includes(item.source) ? " · Following" : ""}</small></span>
    </button>
  );

  const setThemeAndPersist = (nextTheme: Theme) => {
    if (!persistTheme(nextTheme)) setStorageWarning("Browser storage is unavailable. Your theme may reset when you leave.");
  };

  const setScaleAndPersist = (nextScale: TextScale) => {
    if (!persistTextScale(nextScale)) setStorageWarning("Browser storage is unavailable. Your text size may reset when you leave.");
  };

  const getCounts = (id: string): EngagementCounts => {
    const stored = engagements[id];
    return {
      likes: stored?.likes ?? (likedArticleSet.has(id) || likedVideoSet.has(id) ? 1 : 0),
      shares: stored?.shares ?? 0,
      bookmarks: stored?.bookmarks ?? (savedIds.has(id) || savedVideoSet.has(id) ? 1 : 0),
    };
  };

  const recordMetric = (id: string, metric: EngagementMetric, delta = 1) => {
    const current = engagements[id] ?? getCounts(id);
    const next = {
      ...engagements,
      [id]: { ...current, [metric]: Math.max(0, current[metric] + delta) },
    };
    if (!persistEngagements(next)) setStorageWarning("Activity could not be saved in this browser.");
  };

  const trackInterest = (text: string) => {
    const matched = getTopicsForText(text);
    if (!matched.length) return;
    const next = { ...interests };
    matched.forEach((topic) => { next[topic] = (next[topic] ?? 0) + 1; });
    if (!persistInterests(next)) setStorageWarning("Topic preferences could not be saved in this browser.");
  };

  const recordArticleRead = (articleId?: string) => {
    if (articleId) {
      markSeen(articleId);
      const article = [...articles, ...bookmarks].find((item) => item.id === articleId);
      if (article) recordBehaviorEvent("open", article);
    }
    const today = new Date().toISOString().slice(0, 10);
    if (!readDays.includes(today) && !persistReadDays([today, ...readDays].slice(0, 365))) {
      setStorageWarning("Reading history could not be saved in this browser.");
    }
    if (articleId && !readArticleIds.includes(articleId)) {
      persistReadArticleIds([articleId, ...readArticleIds].slice(0, 500));
    }
  };

  const markNotInterested = (item: Article | VideoStory) => {
    if (dismissedItems.includes(item.id)) return;
    const previousDismissed = dismissedItems;
    const previousInterests = interests;
    const previousSourcePenalties = downgradedSources;
    const nextDismissed = [item.id, ...dismissedItems];
    const nextInterests = lowerTopicScores(interests, `${item.title} ${item.summary} ${item.topic ?? ""}`);
    const nextSourcePenalties = {
      ...downgradedSources,
      [item.source]: (downgradedSources[item.source] ?? 0) + 1,
    };
    if (
      !persistDismissedItems(nextDismissed) ||
      !persistInterests(nextInterests) ||
      !persistDowngradedSources(nextSourcePenalties)
    ) {
      setStorageWarning("This feedback could not be saved in this browser.");
      return;
    }
    const behaviorEventId = recordBehaviorEvent("not_interested", item);
    if (selectedArticle?.id === item.id || selectedVideo?.id === item.id) {
      setSelectedArticle(null);
      setSelectedVideo(null);
      setSection("home");
    }
    showToast("We’ll show you fewer stories like this.", {
      label: "Undo",
      run: () => {
        const restored = [
          persistDismissedItems(previousDismissed),
          persistInterests(previousInterests),
          persistDowngradedSources(previousSourcePenalties),
        ].every(Boolean);
        if (!restored) setStorageWarning("Recommendation feedback could not be fully restored in this browser.");
        if (behaviorEventId) {
          const nextEvents = behaviorEventsRef.current.filter((event) => event.id !== behaviorEventId);
          if (persistBehaviorEvents(nextEvents)) behaviorEventsRef.current = nextEvents;
          else setStorageWarning("Recommendation activity could not be restored in this browser.");
        }
        showToast("Recommendation restored");
      },
    });
  };

  const toggleBookmark = (article: Article) => {
    const removing = savedIds.has(article.id);
    const next = removing
      ? bookmarks.filter((saved) => saved.id !== article.id)
      : [article, ...bookmarks];
    if (persistBookmarks(next)) {
      setStorageWarning(null);
      recordMetric(article.id, "bookmarks", removing ? -1 : 1);
      if (!removing) {
        trackInterest(`${article.title} ${article.summary}`);
        recordBehaviorEvent("bookmark", article);
      }
      showToast(removing ? "Removed from Bookmarks" : "Saved to Bookmarks");
    } else {
      setStorageWarning("Bookmarks could not be saved to this browser. They will remain until this tab closes.");
    }
  };

  const toggleArticleLike = (article: Article) => {
    const removing = likedArticleSet.has(article.id);
    const next = removing
      ? likedArticles.filter((id) => id !== article.id)
      : [article.id, ...likedArticles];
    if (!persistLikedArticles(next)) {
      setStorageWarning("Liked stories could not be saved in this browser.");
      return;
    }
    recordMetric(article.id, "likes", removing ? -1 : 1);
    if (!removing) {
      trackInterest(`${article.title} ${article.summary}`);
      recordBehaviorEvent("like", article);
    }
    showToast(removing ? "Removed story like" : "Story liked");
  };

  const toggleVideoCollection = (
    video: VideoStory,
    current: VideoStory[],
    persist: (value: VideoStory[]) => boolean,
    metric: "likes" | "bookmarks",
  ) => {
    const removing = current.some((item) => item.id === video.id);
    const next = removing
      ? current.filter((item) => item.id !== video.id)
      : [video, ...current];
    if (persist(next)) {
      setStorageWarning(null);
      recordMetric(video.id, metric, removing ? -1 : 1);
      if (!removing) {
        trackInterest(`${video.title} ${video.summary}`);
        recordBehaviorEvent(metric === "likes" ? "like" : "bookmark", video);
      }
      showToast(removing
        ? metric === "likes" ? "Removed video like" : "Removed from Bookmarks"
        : metric === "likes" ? "Tech Shot liked" : "Saved to Bookmarks");
    } else {
      setStorageWarning("Video activity could not be saved to this browser.");
    }
  };

  const recordVideoWatch = useCallback((video: VideoStory) => {
    markSeen(video.id);
    recordBehaviorEvent("open", video);
    if (watchHistory[0]?.id === video.id) return;
    const next = [video, ...watchHistory.filter((item) => item.id !== video.id)].slice(0, 30);
    if (!persistWatchHistory(next)) setStorageWarning("Watch history could not be saved to this browser.");
  }, [markSeen, persistWatchHistory, recordBehaviorEvent, watchHistory]);
  const recordTechShotView = useCallback((video: VideoStory) => {
    recordVideoWatch(video);
    recordBehaviorEvent("dwell_qualified", video);
  }, [recordBehaviorEvent, recordVideoWatch]);
  const recordTechShotQuickSkip = useCallback((video: VideoStory) => {
    recordBehaviorEvent("quick_skip", video);
  }, [recordBehaviorEvent]);

  useEffect(() => {
    const target = section === "read"
      ? selectedArticle
      : section === "watch" ? selectedVideo : null;
    if (!target) return;
    const timer = window.setTimeout(() => {
      recordBehaviorEvent("dwell_qualified", target);
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [recordBehaviorEvent, section, selectedArticle, selectedVideo]);

  const openVideo = (video: VideoStory) => {
    recordVideoWatch(video);
    setSelectedVideo(video);
    setSelectedArticle(null);
    setSection("watch");
  };

  const openTechShot = (video: VideoStory) => {
    setTechShotsStartId(video.id);
    setSection("tech-shots");
  };

  const openArticle = (article: Article) => {
    recordArticleRead(article.id);
    setSelectedArticle(article);
    setSelectedVideo(null);
    setSection("read");
  };

  const requestAccountSync = () => {
    if (!user) {
      setAuthDestination("stay");
      setAuthOpen(true);
      return;
    }
    void syncProfile({ interests }).then((synced) => {
      showToast(synced
        ? "Topic preferences synced"
        : "Your profile data remains saved on this browser");
    }).catch(() => {
      showToast("Sync failed — your local data is safe");
    });
  };

  useEffect(() => {
    if (!user || usesLocalFallback) return;
    void syncProfile({ interests }).catch(() => {
      showToast("Topic sync failed; your preferences remain local");
    });
  }, [interests, showToast, syncProfile, user, usesLocalFallback]);

  const explainVideo = (video: VideoStory) => {
    setSelectedVideo(null);
    openExplanation({
      id: `video:${video.id}`,
      title: video.title,
      link: video.link,
      source: video.source,
      summary: video.summary,
      image: video.thumbnail,
      publishedAt: video.publishedAt,
      category: "AI & Tech",
    });
  };

  const releaseServerAudio = useCallback(() => {
    const audio = serverAudioRef.current;
    serverAudioRef.current = null;
    if (audio) {
      audio.pause();
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
    }
    if (serverAudioUrlRef.current) URL.revokeObjectURL(serverAudioUrlRef.current);
    serverAudioUrlRef.current = null;
  }, []);

  const playServerNarration = async (
    session: SpeechSession,
    rate: number,
    onPlaybackError: () => void,
  ): Promise<boolean> => {
    if (!navigator.onLine || session.resumeAt > 0) return false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4_000);
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: session.text }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) return false;
      const audioUrl = URL.createObjectURL(await response.blob());
      if (speechSessionRef.current !== session) {
        URL.revokeObjectURL(audioUrl);
        return false;
      }
      const audio = new Audio(audioUrl);
      audio.playbackRate = rate;
      audio.preload = "auto";
      serverAudioRef.current = audio;
      serverAudioUrlRef.current = audioUrl;
      activeSpeechVoiceRef.current = "Azure Aria Neural (server)";
      audio.onplay = () => {
        if (speechSessionRef.current !== session) return;
        setSpeakingId(session.id);
        setSpeechLabel(session.label);
        setSpeechPaused(false);
        setLoadError(null);
      };
      audio.onended = () => {
        if (speechSessionRef.current !== session) return;
        releaseServerAudio();
        speechSessionRef.current = null;
        activeSpeechVoiceRef.current = null;
        setSpeakingId(null);
        setSpeechPaused(false);
        advanceBriefingRef.current(session.id);
      };
      audio.onerror = () => {
        if (speechSessionRef.current !== session) return;
        releaseServerAudio();
        activeSpeechVoiceRef.current = null;
        onPlaybackError();
      };
      await audio.play();
      return true;
    } catch {
      if (serverAudioRef.current) releaseServerAudio();
      return false;
    } finally {
      window.clearTimeout(timeout);
    }
  };

  const speakText = (
    text: string,
    id: string,
    label = "Reading story",
    rateOverride?: number,
    resumeAt = 0,
  ) => {
    if (!label.startsWith("Morning Brief")) briefingQueueRef.current = null;
    const story = id.startsWith("video:")
      ? videos.find((video) => video.id === id.slice("video:".length))
      : [...articles, ...bookmarks].find((article) => article.id === id);
    if (story && label !== "Voice preview") recordBehaviorEvent("ai_or_tts", story);
    const startAt = Math.max(0, Math.min(resumeAt, text.length));
    releaseServerAudio();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    speechRef.current = null;
    const session: SpeechSession = { text, id, label, resumeAt: startAt };
    speechSessionRef.current = session;
    setSpeakingId(id);
    setSpeechLabel(label);
    setSpeechPaused(false);
    let browserStarted = false;
    const startBrowserNarration = () => {
      if (browserStarted) return;
      browserStarted = true;
      if (speechSessionRef.current !== session || !("speechSynthesis" in window)) {
        if (!("speechSynthesis" in window)) {
          speechSessionRef.current = null;
          setSpeakingId(null);
          briefingQueueRef.current = null;
          setLoadError("Text-to-speech is not available in this browser.");
        }
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text.slice(startAt));
      utterance.rate = rateOverride ?? speechRate;
      utterance.pitch = 1.03;
      const narrationVoice = chooseNarrationVoice(
        window.speechSynthesis.getVoices(),
        speechVoiceUri,
      );
      utterance.voice = narrationVoice;
      activeSpeechVoiceRef.current = narrationVoice?.name ?? null;
      utterance.onstart = () => {
        if (speechRef.current !== utterance) return;
        setSpeakingId(id);
        setSpeechLabel(label);
        setSpeechPaused(false);
        setLoadError(null);
      };
      utterance.onboundary = (event) => {
        if (speechRef.current !== utterance || speechSessionRef.current !== session) return;
        const offset = Number.isFinite(event.charIndex) ? event.charIndex : 0;
        session.resumeAt = Math.min(text.length, startAt + Math.max(0, offset));
      };
      utterance.onend = () => {
        if (speechRef.current !== utterance) return;
        speechRef.current = null;
        speechSessionRef.current = null;
        activeSpeechVoiceRef.current = null;
        setSpeakingId(null);
        setSpeechPaused(false);
        advanceBriefingRef.current(session.id);
      };
      utterance.onerror = () => {
        if (speechRef.current !== utterance) return;
        speechRef.current = null;
        speechSessionRef.current = null;
        activeSpeechVoiceRef.current = null;
        setSpeakingId(null);
        setSpeechPaused(false);
        advanceBriefingRef.current(session.id);
      };
      speechRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    };
    void playServerNarration(session, rateOverride ?? speechRate, startBrowserNarration)
      .then((played) => {
        if (!played) startBrowserNarration();
      })
      .catch(() => {
        if (speechSessionRef.current !== session) return;
        speechSessionRef.current = null;
        setSpeakingId(null);
        briefingQueueRef.current = null;
        setLoadError("Narration could not start. Try another story or your browser's speech settings.");
      });
  };

  const playBriefingItem = (index: number) => {
    const queue = briefingQueueRef.current;
    const article = queue?.items[index];
    if (!queue || !article) {
      briefingQueueRef.current = null;
      setSpeakingId(null);
      setSpeechPaused(false);
      return;
    }
    queue.index = index;
    speakText(
      `${article.title}. ${truncate(article.summary, 150)}`,
      article.id,
      `Morning Brief ${index + 1} of ${queue.items.length}`,
    );
  };
  playBriefingItemRef.current = playBriefingItem;

  const advanceBriefing = (completedId?: string) => {
    const queue = briefingQueueRef.current;
    if (!queue) return;
    const currentItem = queue.items[queue.index];
    if (completedId && currentItem?.id !== completedId) return;
    if (queue.index + 1 >= queue.items.length) {
      briefingQueueRef.current = null;
      setSpeakingId(null);
      setSpeechPaused(false);
      return;
    }
    playBriefingItemRef.current(queue.index + 1);
  };
  advanceBriefingRef.current = advanceBriefing;

  const skipBriefing = () => {
    const queue = briefingQueueRef.current;
    if (!queue) return;
    const currentId = queue.items[queue.index]?.id;
    releaseServerAudio();
    speechRef.current = null;
    speechSessionRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingId(null);
    setSpeechPaused(false);
    advanceBriefingRef.current(currentId);
  };

  const toggleSpeechPlayback = () => {
    const audio = serverAudioRef.current;
    if (audio) {
      if (audio.paused) {
        void audio.play().then(() => setSpeechPaused(false)).catch(() => {
          setLoadError("Server narration could not resume. Close it and try browser narration.");
        });
      } else {
        audio.pause();
        setSpeechPaused(true);
      }
      return;
    }
    if (!("speechSynthesis" in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setSpeechPaused(false);
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setSpeechPaused(true);
    }
  };

  const stopSpeech = () => {
    briefingQueueRef.current = null;
    releaseServerAudio();
    speechRef.current = null;
    speechSessionRef.current = null;
    activeSpeechVoiceRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingId(null);
    setSpeechLabel("Reading story");
    setSpeechPaused(false);
  };

  useEffect(() => () => {
    releaseServerAudio();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, [releaseServerAudio]);

  const cycleSpeechSpeed = () => {
    const speeds = [1, 1.25, 1.5];
    const currentIndex = speeds.indexOf(speechRate);
    const next = speeds[(currentIndex + 1) % speeds.length];
    changeSpeechSpeed(next);
  };

  const changeSpeechSpeed = (next: number) => {
    if (!persistSpeechRate(next)) {
      setStorageWarning("Browser storage is unavailable. Speech speed may reset when you leave.");
      return;
    }
    if (serverAudioRef.current) {
      serverAudioRef.current.playbackRate = next;
      return;
    }
    const session = speechSessionRef.current;
    if (speakingId && session) {
      speakText(session.text, session.id, session.label, next, session.resumeAt);
    }
  };

  const playMorningTopFive = () => {
    const topFive = primaryClusterItems(articles).slice(0, 5);
    if (!topFive.length) return;
    stopSpeech();
    briefingQueueRef.current = { items: topFive, index: 0 };
    playBriefingItemRef.current(0);
  };

  const requestStoryEmbedding = async (item: Article | VideoStory) => {
    if (storyEmbeddingsRef.current[item.id] || embeddingRequestsRef.current.has(item.id)) return;
    embeddingRequestsRef.current.add(item.id);
    try {
      const currentTaste = deriveTasteEmbedding(behaviorEventsRef.current, storyEmbeddingsRef.current);
      const response = await fetch("/api/recommendations/embedding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey.trim() ? { "x-gemini-api-key": geminiKey.trim() } : {}),
          ...(user?.accessToken ? { Authorization: `Bearer ${user.accessToken}` } : {}),
        },
        body: JSON.stringify({
          contentId: item.id,
          profileId: user?.accessToken ? profileId ?? undefined : undefined,
          source: item.source,
          text: `${item.title}\n${truncate(item.summary, 150)}`,
          ...(currentTaste ? { tasteEmbedding: currentTaste } : {}),
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!response.ok) return;
      const data = await response.json() as { embedding?: unknown };
      if (
        !Array.isArray(data.embedding) ||
        data.embedding.length !== EMBEDDING_DIMENSIONS ||
        !data.embedding.every((value) => typeof value === "number" && Number.isFinite(value))
      ) return;
      const next = Object.fromEntries(
        [...Object.entries(storyEmbeddingsRef.current).filter(([id]) => id !== item.id), [item.id, data.embedding]]
          .slice(-MAX_STORY_EMBEDDINGS),
      ) as StoryEmbeddingMap;
      if (!persistStoryEmbeddings(next)) {
        setStorageWarning("Semantic ranking data could not be saved in this browser.");
        return;
      }
      storyEmbeddingsRef.current = next;
    } catch {
      // Semantic ranking is optional; the local topic-based ranking remains active.
    } finally {
      embeddingRequestsRef.current.delete(item.id);
    }
  };

  const requestKeyTakeaways = async (item: Article | VideoStory) => {
    const cacheKey = `takeaways:${item.id}`;
    setTakeawayOpenId((current) => current === item.id ? null : item.id);
    if (explanations[cacheKey] || takeawayRequestsRef.current.has(item.id)) return;
    takeawayRequestsRef.current.add(item.id);
    setTakeawayLoadingIds((current) => ({ ...current, [item.id]: true }));
    setTakeawayErrors((current) => ({ ...current, [item.id]: "" }));
    recordBehaviorEvent("ai_or_tts", item);
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey.trim() ? { "x-gemini-api-key": geminiKey.trim() } : {}),
        },
        body: JSON.stringify({
          title: item.title,
          summary: truncate(item.summary, 150),
          language: explainLanguage,
        }),
      });
      const data = await response.json() as { explanation?: string; error?: string };
      if (!response.ok || !data.explanation) {
        throw new Error(data.error || "Key Takeaways are temporarily unavailable.");
      }
      setExplanations((current) => ({ ...current, [cacheKey]: data.explanation! }));
      void requestStoryEmbedding(item);
    } catch (error) {
      setTakeawayErrors((current) => ({
        ...current,
        [item.id]: error instanceof Error ? error.message : "Key Takeaways are temporarily unavailable.",
      }));
    } finally {
      setTakeawayLoadingIds((current) => ({ ...current, [item.id]: false }));
      takeawayRequestsRef.current.delete(item.id);
    }
  };

  const explainKey = (article: Article, language: ExplanationLanguage) =>
    `${article.id}:${language}`;

  const requestExplanation = async (
    article: Article,
    language: ExplanationLanguage,
  ) => {
    const cacheKey = explainKey(article, language);
    if (explanations[cacheKey]) {
      setExplainError(null);
      return;
    }
    setExplainLoading(true);
    setExplainError(null);
    try {
      const response = await fetch("/api/explain", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey.trim() ? { "x-gemini-api-key": geminiKey.trim() } : {}),
        },
        body: JSON.stringify({
          title: article.title,
          summary: truncate(article.summary, 150),
          language,
        }),
      });
      const data = (await response.json()) as { explanation?: string; error?: string };
      if (!response.ok || !data.explanation) {
        throw new Error(data.error || "Could not create an explanation.");
      }
      setExplanations((current) => ({ ...current, [cacheKey]: data.explanation! }));
    } catch (error) {
      setExplainError(error instanceof Error ? error.message : "Could not create an explanation.");
    } finally {
      setExplainLoading(false);
    }
  };

  const openExplanation = (article: Article) => {
    recordBehaviorEvent("ai_or_tts", article);
    void requestStoryEmbedding(article);
    setExplainTarget(article);
    void requestExplanation(article, explainLanguage);
  };

  const shareArticle = async (article: Article) => {
    const explanation = explanations[explainKey(article, explainLanguage)];
    const text = `${article.title}\n${article.link}${explanation ? `\n\n${explanation}` : ""}`;
    try {
      const nativeShare: unknown = Reflect.get(navigator, "share");
      if (typeof nativeShare === "function") {
        await Reflect.apply(nativeShare, navigator, [{
          title: article.title,
          text: explanation ? `${article.title}\n\n${explanation}` : article.title,
          url: article.link,
        }]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      recordMetric(article.id, "shares");
      setShareFeedback(article.id);
      showToast(typeof nativeShare === "function" ? "Story shared" : "Link copied");
      window.setTimeout(() => setShareFeedback((current) => current === article.id ? null : current), 2_000);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(text);
        recordMetric(article.id, "shares");
        setShareFeedback(article.id);
        showToast("Link copied");
        window.setTimeout(() => setShareFeedback(null), 2_000);
      } catch {
        setLoadError("Sharing is unavailable. Copy the article link from its source page.");
      }
    }
  };

  const shareVideo = async (video: VideoStory) => {
    try {
      const nativeShare: unknown = Reflect.get(navigator, "share");
      if (typeof nativeShare === "function") {
        await Reflect.apply(nativeShare, navigator, [{ title: video.title, text: `${video.title} · ${video.source}`, url: video.link }]);
      } else {
        await navigator.clipboard.writeText(`${video.title}\n${video.link}`);
      }
      recordMetric(video.id, "shares");
      setShareFeedback(video.id);
      showToast(typeof nativeShare === "function" ? "Video shared" : "Link copied");
      window.setTimeout(() => setShareFeedback((current) => current === video.id ? null : current), 2_000);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(`${video.title}\n${video.link}`);
        recordMetric(video.id, "shares");
        setShareFeedback(video.id);
        showToast("Link copied");
        window.setTimeout(() => setShareFeedback(null), 2_000);
      } catch {
        setLoadError("Sharing is unavailable. Open the video on YouTube to copy its link.");
      }
    }
  };

  const toggleOnboardingTopic = (topic: TopicId) => {
    setOnboardingSelection((current) => {
      const next = new Set(current);
      if (next.has(topic)) next.delete(topic);
      else next.add(topic);
      return next;
    });
  };

  const finishOnboarding = (skip = false) => {
    const initialScores = skip
      ? interests
      : Object.fromEntries([...onboardingSelection].map((topic) => [topic, 3])) as TopicScores;
    const topicsSaved = persistInterests(initialScores);
    const completionSaved = persistOnboardingComplete(true);
    if (!topicsSaved || !completionSaved) {
      setStorageWarning("Personalization could not be saved in this browser.");
    }
    setOnboardingOpen(false);
    if (!skip && onboardingSelection.size) {
      setFeedMode("for-you");
      showToast("Your feed is ready");
    }
  };

  const finishAuth = (signedInUser: { name: string }) => {
    setAuthOpen(false);
    if (authDestination === "profile") setSection("profile");
    showToast(`Welcome, ${signedInUser.name}`);
  };

  const handleSignOut = () => {
    void signOut().then(() => {
      setSection("home");
      showToast("Signed out. Your local bookmarks are still here.");
    }).catch(() => showToast("Could not sign out. Your local data is safe."));
  };

  const resetLocalTestData = () => {
    try {
      const appKeys = Array.from(
        { length: window.localStorage.length },
        (_, index) => window.localStorage.key(index),
      ).filter((key): key is string => key !== null && /^(tech-radar:|techtube:)/.test(key));
      appKeys.forEach((key) => window.localStorage.removeItem(key));
      const sessionKeys = Array.from(
        { length: window.sessionStorage.length },
        (_, index) => window.sessionStorage.key(index),
      ).filter((key): key is string => key !== null && key.startsWith("techtube:"));
      sessionKeys.forEach((key) => window.sessionStorage.removeItem(key));
      window.location.reload();
    } catch {
      setStorageWarning("Local test data could not be reset. Check this browser’s storage permissions.");
    }
  };

  const submitReviewLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const url = new URL(reviewLink.trim());
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        showToast("Use a public http or https link");
        return;
      }
      const normalized = url.href;
      const next = [normalized, ...reviewLinks.filter((entry) => entry !== normalized)].slice(0, 20);
      if (!persistReviewLinks(next)) {
        setStorageWarning("This link could not be saved to the local review queue.");
        return;
      }
      setReviewLink("");
      showToast("Link added to your local review queue");
    } catch {
      showToast("Enter a valid article or video URL");
    }
  };

  const removeReviewLink = (link: string) => {
    if (!persistReviewLinks(reviewLinks.filter((entry) => entry !== link))) {
      setStorageWarning("This review link could not be removed from browser storage.");
    }
  };

  const handlePilotFeedback = async () => {
    const report = [
      "TechTube 10-Day Pilot Feedback / Bug Report",
      `App version: ${APP_VERSION}`,
      `Current tab: ${section === "tech-shots" ? "Tech Shots" : section.replace("-", " ")}`,
      `Device/browser: ${navigator.userAgent}`,
      `Platform: ${navigator.platform || "Not reported"}`,
      `Viewport: ${window.screen.width} × ${window.screen.height} @ ${window.devicePixelRatio || 1}x`,
      `Network: ${navigator.onLine ? "Online" : "Offline"}`,
      `Active TTS voice: ${(speakingId ? activeSpeechVoiceRef.current : null) ?? selectedVoice?.name ?? "Browser default / unavailable"}`,
    ].join("\n");
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(report);
      showToast("Pilot report copied. Send it to support@techtube.app");
    } catch {
      const subject = encodeURIComponent(`TechTube pilot report · v${APP_VERSION}`);
      const body = encodeURIComponent(report);
      window.location.href = `mailto:support@techtube.app?subject=${subject}&body=${body}`;
    }
  };

  const toggleFollowSource = (source: string) => {
    const following = followedSources.includes(source);
    const next = following
      ? followedSources.filter((item) => item !== source)
      : [...followedSources, source];
    if (persistFollowedSources(next)) showToast(following ? `Unfollowed ${source}` : `Following ${source}`);
  };

  const submitSearch = () => {
    const query = search.trim();
    if (!query) return;
    if (!persistRecentSearches(dedupeRecentSearches([query, ...recentSearches]))) {
      setStorageWarning("Recent searches could not be saved in this browser.");
    }
    searchInputRef.current?.blur();
    setSearchFocused(false);
  };

  const removeRecentSearch = (query: string) => {
    persistRecentSearches(recentSearches.filter((item) => item !== query));
  };

  const openSection = (nextSection: Section) => {
    if (nextSection !== section && speechSessionRef.current) stopSpeech();
    if (nextSection === "profile" && !user) {
      setAuthDestination("profile");
      setAuthOpen(true);
      return;
    }
    setSection(nextSection);
    if (nextSection !== "watch") setSelectedVideo(null);
    if (nextSection !== "read") setSelectedArticle(null);
    if (nextSection === "home") setActiveTab("All");
  };

  const navItems: { id: Section; label: string; icon: typeof Home }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "tech-shots", label: "Tech Shots", icon: Clapperboard },
    { id: "sources", label: "Sources", icon: ListVideo },
    { id: "you", label: "You", icon: Library },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const setCategoryTab = (tab: NewsTab) => {
    setActiveTab(tab);
    setSection("home");
    setVisibleCount(18);
  };
  const isSavedView = section === "saved";
  const showNewsSection = section === "home" || isSavedView;

  const sizeControl = (
    <div className="text-size-control" role="group" aria-label="Text size">
      <button onClick={() => setScaleAndPersist("small")} aria-pressed={textScale === "small"} aria-label="Smaller text">A-</button>
      <button onClick={() => setScaleAndPersist("normal")} aria-pressed={textScale === "normal"} aria-label="Default text size">A</button>
      <button onClick={() => setScaleAndPersist("large")} aria-pressed={textScale === "large"} aria-label="Larger text">A+</button>
    </div>
  );

  return (
    <div className={`tech-app theme-${theme} type-${textScale}`} data-theme={theme}>
      <div className="app-shell">
        <header className="site-header">
          <button
            className="header-icon-button sidebar-menu-button"
            onClick={() => persistSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <Menu size={20} />
          </button>
          <button className="brand-lockup" onClick={() => openSection("home")} aria-label="TechTube home">
            <Image src="/techtube-logo.svg" alt="" width={40} height={40} className="brand-mark" />
            <span className="brand-copy">
              <span className="brand-name">TechTube</span>
              <span className="brand-subtitle">TECH · NEWS · VIDEO</span>
            </span>
          </button>
          <div className="youtube-search-wrap">
            <label className="youtube-search">
              <Search size={18} />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submitSearch();
                  if (event.key === "Escape") setSearchFocused(false);
                }}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setVisibleCount(18);
                }}
                placeholder="Search TechTube"
                aria-label="Search TechTube"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
                  <X size={16} />
                </button>
              )}
            </label>
            {searchFocused && !search.trim() && recentSearches.length > 0 && (
              <div className="recent-search-popover">
                <div className="recent-search-heading">
                  <strong>Recent searches</strong>
                  <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => persistRecentSearches([])}>Clear all</button>
                </div>
                {recentSearches.map((query) => (
                  <div className="recent-search-row" key={query}>
                    <button type="button" className="recent-search-query" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSearch(query); setSearchFocused(false); }}>
                      <Search size={14} /> {query}
                    </button>
                    <button type="button" className="recent-search-remove" aria-label={`Remove recent search ${query}`} onMouseDown={(event) => event.preventDefault()} onClick={() => removeRecentSearch(query)}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="header-tools">
            <button className="header-icon-button" onClick={() => void loadNews(true)} disabled={refreshing} aria-label="Refresh feeds" title="Refresh feeds">
              <RefreshCw size={18} className={refreshing ? "spin" : ""} />
            </button>
            <button className="header-icon-button" onClick={playMorningTopFive} disabled={!articles.length} aria-label="Play AI morning brief" title="AI Brief">
              <Sparkles size={18} />
            </button>
            <button className="header-avatar" onClick={() => openSection("you")} aria-label="Open Your library">
              {user?.name?.charAt(0).toUpperCase() ?? "Y"}
            </button>
          </div>
        </header>

        <div className="youtube-chip-bar" role="group" aria-label="Browse categories">
          {["All", "For You", "AI", "Mobile", "Gadgets", "Coding", "Startups", "Cybersecurity", "Space", "Latest"].map((chip) => (
            <button
              key={chip}
              className={chip === "All" && section === "home" ? "youtube-chip active" : "youtube-chip"}
              onClick={() => {
                setSection("home");
                if (chip === "For You") {
                  setFeedMode("for-you");
                  setActiveTab("All");
                  setSearch("");
                } else if (chip === "Latest") {
                  setFeedMode("latest");
                  setActiveTab("All");
                  setSearch("");
                } else if (chip === "All") {
                  setActiveTab("All");
                  setSearch("");
                } else {
                  setActiveTab("All");
                  setSearch(chip);
                }
              }}
            >
              {chip}
            </button>
          ))}
        </div>

        <div className={`youtube-layout ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
          <aside className="desktop-sidebar" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  className={`sidebar-item ${active ? "sidebar-active" : ""}`}
                  onClick={() => openSection(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <Icon size={21} strokeWidth={active ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>
          <main
            className="main-content"
            onTouchStart={(event) => {
              touchStartYRef.current =
                section === "home" && event.touches.length === 1 && window.scrollY <= 0
                  ? event.touches[0]?.clientY ?? null
                  : null;
            }}
            onTouchEnd={(event) => {
              const startY = touchStartYRef.current;
              touchStartYRef.current = null;
              const endY = event.changedTouches[0]?.clientY;
              if (
                startY !== null &&
                endY !== undefined &&
                section === "home" &&
                window.scrollY <= 0 &&
                endY - startY >= 90 &&
                navigator.onLine &&
                !refreshing
              ) {
                void loadNews(true);
              }
            }}
          >
          {offline && (
            <div className="offline-banner" role="status">
              <span className="offline-dot" /> Offline Mode — showing cached stories and saved items
            </div>
          )}
          <section className="welcome-row">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="live-indicator" /> DAILY INTELLIGENCE · {payload?.activeSources.length ?? 0} SOURCES</div>
              <h1>Tech, in<br className="mobile-break" /> <em>your feed.</em></h1>
              <p>Stories, creators, and ideas shaping what comes next.</p>
            </div>
            <div className="welcome-actions">
              <span className="updated-time">
                <Activity size={14} />
                {payload?.updatedAt
                  ? `Updated ${new Date(payload.updatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                  : "Connecting to sources"}
              </span>
              <button
                className="refresh-button"
                onClick={() => void loadNews(true)}
                disabled={refreshing}
                aria-label="Refresh news feeds"
              >
                <RefreshCw size={16} className={refreshing ? "spin" : ""} />
                <span>{refreshing ? "Refreshing" : "Refresh"}</span>
              </button>
              <button className="morning-button" onClick={playMorningTopFive} disabled={!articles.length}>
                <Play size={16} fill="currentColor" />
                <span>Play Morning Top 5</span>
              </button>
            </div>
          </section>

          <AnimatePresence>
            {speakingId && (
              <motion.div
                className="speech-player"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                role="status"
                aria-live="polite"
              >
                <span className="speech-wave"><i /><i /><i /><i /></span>
                <span className="speech-label">{speechLabel}</span>
                <button className="speech-control" onClick={toggleSpeechPlayback} aria-label={speechPaused ? "Resume speech" : "Pause speech"}>
                  {speechPaused ? <Play size={16} /> : <Pause size={16} />}
                </button>
                {speechLabel.startsWith("Morning Brief") && (
                  <button className="speech-control" onClick={skipBriefing} aria-label="Skip to next briefing story">
                    <SkipForward size={16} />
                  </button>
                )}
                <button className="speech-speed-button" onClick={cycleSpeechSpeed} aria-label={`Speech speed ${speechRate === 1.25 ? "1.25" : speechRate === 1.5 ? "1.5" : "1"} times. Change speed`}>
                  {speechRate === 1.25 ? "1.25×" : speechRate === 1.5 ? "1.5×" : "1×"}
                </button>
                <button className="speech-control" onClick={stopSpeech} aria-label="Stop speech"><X size={16} /></button>
              </motion.div>
            )}
          </AnimatePresence>

          {loadError && (
            <div className="inline-alert" role="alert">
              <p>{loadError}</p>
              <button onClick={() => void loadNews(true)}>Try again</button>
            </div>
          )}

          {showNewsSection ? (
            <>
              {!isSavedView && (
                <>
                  <section className="trending-section" aria-labelledby="trending-title">
                    <div className="section-heading">
                      <div>
                        <div className="eyebrow"><TrendingUp size={14} /> WHAT’S MOVING</div>
                        <h2 id="trending-title">Trending now</h2>
                      </div>
                      <span className="section-aside"><span className="live-indicator" /> {freshArticles.length ? "LAST 6 HOURS" : "LATEST STORIES"}</span>
                    </div>
                    {loading && !payload ? (
                      <div className="trending-skeleton shimmer" />
                    ) : topArticles.length ? (
                      <div className="trending-rail" role="list" aria-label="Trending and breaking stories">
                        {topArticles.map((article, index) => (
                          <motion.a
                            className={`trending-card ${sourceClass(article.source)}`}
                            href={article.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            key={article.id}
                            role="listitem"
                            onClick={() => recordArticleRead(article.id)}
                            initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.045 }}
                          >
                            <span className="trending-card-top">
                              <span className="trend-source">Source: {article.source}</span>
                              {isRecent(article) && <span className="new-pill"><i /> NEW</span>}
                            </span>
                            <span className="trending-headline">{article.title}</span>
                            <span className="trending-time">
                              <span>{relativeTime(article.publishedAt)}</span>
                              <span>Read Full Article on {article.source} ↗</span>
                            </span>
                            <span className="trending-engagement">
                              <Heart size={12} /> {getCounts(article.id).likes}
                              <Share2 size={12} /> {getCounts(article.id).shares}
                              <Bookmark size={12} /> {getCounts(article.id).bookmarks}
                            </span>
                          </motion.a>
                        ))}
                      </div>
                    ) : (
                      <div className="quiet-empty">Stories will appear here as soon as the feeds respond.</div>
                    )}
                  </section>

                  <section className="briefing-banner" aria-label="Listen to your morning briefing">
                    <div className="briefing-icon"><Headphones size={21} /></div>
                    <div className="briefing-copy">
                      <span className="eyebrow">A BETTER WAY TO CATCH UP</span>
                      <strong>Your morning, in five stories.</strong>
                      <span>Let your browser read the latest headlines aloud.</span>
                    </div>
                    <button className="briefing-play" onClick={playMorningTopFive} disabled={!articles.length} aria-label="Play morning top five stories">
                      <Play size={18} fill="currentColor" />
                    </button>
                  </section>

                  {!isSavedView && activeTab === "All" && creatorPicks.length > 0 && (
                    <section className="home-video-shelf" aria-labelledby="creator-picks-title">
                      <div className="section-heading">
                        <div>
                          <div className="eyebrow"><CirclePlay size={14} /> FROM YOUR FAVORITE CREATORS</div>
                          <h2 id="creator-picks-title">Creator picks</h2>
                        </div>
                        <button className="text-link-button" onClick={() => setCategoryTab("Videos")}>See all videos <ArrowUpRight size={14} /></button>
                      </div>
                      <div className="video-grid">
                        {creatorPicks.slice(0, 2).map((video) => (
                          <VideoCard
                            key={video.id}
                            video={video}
                            onPlay={() => openVideo(video)}
                            counts={getCounts(video.id)}
                            liked={likedVideoSet.has(video.id)}
                            saved={savedVideoSet.has(video.id)}
                            onLike={() => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")}
                            onSave={() => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")}
                            onShare={() => void shareVideo(video)}
                            onNotInterested={() => markNotInterested(video)}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {!isSavedView && activeTab === "All" && videos.length > 0 && (
                    <section className="tech-shots-shelf" aria-labelledby="tech-shots-shelf-title">
                      <div className="section-heading">
                        <div>
                          <div className="eyebrow"><Zap size={14} /> VERTICAL TECH</div>
                          <h2 id="tech-shots-shelf-title">Tech Shots</h2>
                        </div>
                        <button className="text-link-button" onClick={() => openSection("tech-shots")}>Open feed <ArrowUpRight size={14} /></button>
                      </div>
                      <div className="tech-shots-shelf-rail">
                        {homeVideos.slice(0, 10).map((video) => (
                          <button className="tech-shot-preview" key={video.id} onClick={() => openTechShot(video)} aria-label={`Open Tech Shot: ${video.title}`}>
                            <span className="tech-shot-preview-art"><Image src={video.thumbnail} alt="" fill unoptimized sizes="180px" /><span className="tech-shot-play"><CirclePlay size={22} /></span></span>
                            <strong>{truncate(video.title, 58)}</strong>
                            <small>{video.source}</small>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="content-toolbar">
                    <label className="search-field">
                      <Search size={18} />
                      <input
                        ref={searchInputRef}
                        type="search"
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value);
                          setVisibleCount(18);
                        }}
                        placeholder="Find a story, source, or idea…"
                        aria-label="Search stories"
                      />
                      {search && <button onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}
                    </label>
                    <label className="select-field">
                      <span className="sr-only">Filter by source</span>
                      <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                        <option>All sources</option>
                        {availableSources.map((source) => <option key={source}>{source}</option>)}
                      </select>
                    </label>
                    <label className="select-field sort-field">
                      <span className="sr-only">Sort stories</span>
                      <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)}>
                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                      </select>
                    </label>
                  </div>

                  <div className="news-tabs" role="group" aria-label="Story categories">
                    {NEWS_TABS.map((tab) => (
                      <button
                        key={tab}
                        className={`news-tab ${activeTab === tab && !isSavedView ? "tab-active" : ""}`}
                        aria-pressed={activeTab === tab && !isSavedView}
                        onClick={() => setCategoryTab(tab)}
                      >
                        {tab === "Videos" ? <Video size={15} /> : null}
                        {tab}
                        {activeTab === tab && !isSavedView && <motion.span layoutId="tab-indicator" className="tab-indicator" />}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {isSavedView && (
                <section className="saved-heading">
                  <div className="eyebrow"><BookmarkCheck size={14} /> YOUR READING LIST</div>
                  <h2>Saved for later<span>.</span></h2>
                  <p>Your stories stay on this device, ready when you are.</p>
                  <button className="button-secondary sync-button" onClick={requestAccountSync}>
                    <CloudUpload size={16} /> {user ? "Sync topic preferences" : "Sign in to sync"}
                  </button>
                </section>
              )}

              <section className="stories-section" aria-label={isSavedView ? "Saved stories" : `${activeTab} stories`}>
                <div className="story-section-heading">
                  <div>
                    <span className="eyebrow">{isSavedView ? "YOUR COLLECTION" : "THE LATEST"}</span>
                    <h2>{isSavedView ? "Saved stories" : activeTab === "All" ? "Fresh from the frontier" : activeTab}</h2>
                  </div>
                  <span className="story-count">
                    {loading && !payload ? "Scanning feeds…" : activeTab === "Videos" ? `${homeVideos.length} videos` : `${homeArticles.length} ${homeArticles.length === 1 ? "story" : "stories"}`}
                  </span>
                </div>

                {loading && !payload ? (
                  <div className="news-grid">
                    {Array.from({ length: 6 }, (_, index) => <ArticleSkeleton key={index} index={index} />)}
                  </div>
                ) : activeTab === "Videos" ? (
                  homeVideos.length ? (
                    <div className="video-grid">
                      {homeVideos.map((video) => (
                        <VideoCard
                          key={video.id}
                          video={video}
                          onPlay={() => openVideo(video)}
                          counts={getCounts(video.id)}
                          liked={likedVideoSet.has(video.id)}
                          saved={savedVideoSet.has(video.id)}
                          onLike={() => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")}
                          onSave={() => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")}
                          onShare={() => void shareVideo(video)}
                          onNotInterested={() => markNotInterested(video)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="empty-panel">
                      <span className="empty-icon"><Video size={23} /></span>
                      <h3>No matching videos.</h3>
                      <p>Try another search or check back after the next feed refresh.</p>
                    </div>
                  )
                ) : homeArticles.length ? (
                  <>
                    <div className="news-grid">
                      {homeArticles.slice(0, visibleCount).map((article) => (
                        <ArticleCard
                          key={article.id}
                          article={article}
                          saved={savedIds.has(article.id)}
                          liked={likedArticleSet.has(article.id)}
                          counts={getCounts(article.id)}
                          speaking={speakingId === article.id}
                          feedback={shareFeedback === article.id}
                          reducedMotion={Boolean(reduceMotion)}
                          onSave={() => toggleBookmark(article)}
                          onLike={() => toggleArticleLike(article)}
                          onRead={() => openArticle(article)}
                          onNotInterested={() => markNotInterested(article)}
                          onExplain={() => openExplanation(article)}
                          onListen={() => {
                            if (speakingId === article.id) toggleSpeechPlayback();
                            else {
                              const explanation = explanations[explainKey(article, explainLanguage)];
                              speakText(
                                `${article.title}. ${article.summary}${explanation ? `. Simple explanation. ${explanation}` : ""}`,
                                article.id,
                                explanation ? "AI summary" : "Reading story",
                              );
                            }
                          }}
                          onShare={() => void shareArticle(article)}
                        />
                      ))}
                    </div>
                    {visibleCount < homeArticles.length && (
                      <button className="load-more-button" onClick={() => setVisibleCount((count) => count + 18)}>
                        <Plus size={17} /> Show more stories
                      </button>
                    )}
                  </>
                ) : (
                  <div className="empty-panel">
                    <span className="empty-icon">{isSavedView ? <Bookmark size={23} /> : <Search size={23} />}</span>
                    <h3>{isSavedView ? "Your reading list is ready." : "No stories found."}</h3>
                    <p>{isSavedView ? "Tap the bookmark on any story to keep it close." : "Try another search or loosen your filters."}</p>
                    {!isSavedView && <button className="button-secondary" onClick={() => { setSearch(""); setSourceFilter("All sources"); setActiveTab("All"); }}>Clear filters</button>}
                  </div>
                )}
              </section>
              {isSavedView && (
                <section className="saved-videos-section" aria-label="Saved, liked, and recently watched videos">
                  <div className="story-section-heading">
                    <div>
                      <span className="eyebrow">YOUR VIDEO COLLECTION</span>
                      <h2>Saved & watched videos</h2>
                    </div>
                    <span className="story-count">{videoActivity.length} videos</span>
                  </div>
                  {videoActivity.length ? (
                    <div className="video-grid">
                      {videoActivity.map((video) => (
                        <VideoCard
                          key={video.id}
                          video={video}
                          onPlay={() => openVideo(video)}
                          counts={getCounts(video.id)}
                          liked={likedVideoSet.has(video.id)}
                          saved={savedVideoSet.has(video.id)}
                          onLike={() => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")}
                          onSave={() => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")}
                          onShare={() => void shareVideo(video)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="empty-panel">
                      <span className="empty-icon"><CirclePlay size={23} /></span>
                      <h3>No video activity yet.</h3>
                      <p>Liked, saved, and watched videos will be collected here on this device.</p>
                    </div>
                  )}
                </section>
              )}
              {payload?.errors.length ? (
                <details className="feed-health">
                  <summary>{payload.errors.length} feed{payload.errors.length === 1 ? "" : "s"} had trouble loading</summary>
                  <ul>{payload.errors.map((error) => <li key={error}>{error}</li>)}</ul>
                </details>
              ) : null}
            </>
          ) : section === "tech-shots" ? (
            <TechShotsFeed
              videos={rankTechShots(primaryClusterItems(visibleVideos), behaviorProfile.quickSkipByContent, feedShuffleSeed)}
              initialVideoId={techShotsStartId}
              likedIds={likedVideoSet}
              savedIds={savedVideoSet}
              getCounts={getCounts}
              onLike={(video) => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")}
              onSave={(video) => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")}
              onShare={(video) => void shareVideo(video)}
              onListen={(video) => speakText(`${video.title}. ${video.summary}`, `video:${video.id}`)}
              onExplain={explainVideo}
              takeawayOpenId={takeawayOpenId}
              takeawayExplanations={explanations}
              takeawayLoadingIds={takeawayLoadingIds}
              takeawayErrors={takeawayErrors}
              onToggleTakeaways={(video) => void requestKeyTakeaways(video)}
              onWatch={recordTechShotView}
              onQuickSkip={recordTechShotQuickSkip}
              onExit={() => openSection("home")}
            />
          ) : section === "watch" && selectedVideo ? (
            <section className="watch-view">
              <div className="watch-primary">
                <div className="watch-frame">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(selectedVideo.videoId)}?autoplay=0&playsinline=1&rel=0&modestbranding=1`}
                    title={`${selectedVideo.title} — ${selectedVideo.source}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
                <div className="watch-meta">
                  <h1>{selectedVideo.title}</h1>
                  <div className="watch-channel-row">
                    <div className="watch-channel">
                      <ChannelAvatar source={selectedVideo.source} image={selectedVideo.channelAvatar} />
                      <div><strong>{selectedVideo.source}</strong><span>Official tech channel</span></div>
                    </div>
                    <button
                      className={`follow-button ${followedSources.includes(selectedVideo.source) ? "following" : ""}`}
                      onClick={() => toggleFollowSource(selectedVideo.source)}
                    >
                      {followedSources.includes(selectedVideo.source) ? "Following" : "Follow"}
                    </button>
                  </div>
                  <div className="watch-action-row">
                    <button onClick={() => toggleVideoCollection(selectedVideo, likedVideos, persistLikedVideos, "likes")}><Heart size={18} /> Like</button>
                    <button onClick={() => void shareVideo(selectedVideo)}><Share2 size={18} /> Share</button>
                    <button onClick={() => toggleVideoCollection(selectedVideo, savedVideos, persistSavedVideos, "bookmarks")}><Bookmark size={18} /> Save</button>
                    <button onClick={() => explainVideo(selectedVideo)}><Sparkles size={18} /> AI Explain</button>
                    <button onClick={() => speakText(`${selectedVideo.title}. ${selectedVideo.summary}`, `video:${selectedVideo.id}`)}><Headphones size={18} /> Listen</button>
                    <button onClick={() => markNotInterested(selectedVideo)}><ThumbsDown size={18} /> Not interested</button>
                  </div>
                  <KeyTakeaways
                    item={selectedVideo}
                    open={takeawayOpenId === selectedVideo.id}
                    explanation={explanations[`takeaways:${selectedVideo.id}`]}
                    loading={Boolean(takeawayLoadingIds[selectedVideo.id])}
                    error={takeawayErrors[selectedVideo.id]}
                    onToggle={() => void requestKeyTakeaways(selectedVideo)}
                  />
                  <details className="watch-description" open>
                    <summary>Description</summary>
                    <p>{truncate(selectedVideo.summary, 150)}</p>
                    <p className="ai-summary-label">Source snippet from the publisher RSS feed · AI Summary (Generated from RSS headline &amp; snippet)</p>
                    <a href={selectedVideo.link} target="_blank" rel="noopener noreferrer">Read Full Article on {selectedVideo.source} ↗</a>
                  </details>
                  <ClusterSources count={selectedVideo.clusterCount} sources={selectedVideo.clusterSources} primarySource={selectedVideo.source} primaryLink={selectedVideo.link} />
                </div>
              </div>
              <aside className="watch-up-next">
                <h2>Up Next</h2>
                {upNextItems.map(renderUpNext)}
              </aside>
            </section>
          ) : section === "read" && selectedArticle ? (
            <section className="watch-view read-view">
              <div className="watch-primary">
                <div className="read-hero"><ArticleArtwork article={selectedArticle} /></div>
                <div className="watch-meta">
                  <h1>{selectedArticle.title}</h1>
                  <div className="watch-channel-row">
                    <div className="watch-channel"><span className={`channel-avatar ${sourceClass(selectedArticle.source)}`}>{selectedArticle.source.slice(0, 2).toUpperCase()}</span><div><strong>{selectedArticle.source}</strong><span>{relativeTime(selectedArticle.publishedAt)}</span></div></div>
                    <button className={`follow-button ${followedSources.includes(selectedArticle.source) ? "following" : ""}`} onClick={() => toggleFollowSource(selectedArticle.source)}>
                      {followedSources.includes(selectedArticle.source) ? "Following" : "Follow"}
                    </button>
                  </div>
                  <div className="watch-action-row">
                    <button onClick={() => toggleArticleLike(selectedArticle)}><Heart size={18} /> Like</button>
                    <button onClick={() => void shareArticle(selectedArticle)}><Share2 size={18} /> Share</button>
                    <button onClick={() => toggleBookmark(selectedArticle)}><Bookmark size={18} /> Save</button>
                    <button onClick={() => openExplanation(selectedArticle)}><Sparkles size={18} /> AI Explain</button>
                    <button onClick={() => speakText(`${selectedArticle.title}. ${selectedArticle.summary}`, selectedArticle.id)}><Headphones size={18} /> Listen</button>
                    <button onClick={() => markNotInterested(selectedArticle)}><ThumbsDown size={18} /> Not interested</button>
                  </div>
                  <KeyTakeaways
                    item={selectedArticle}
                    open={takeawayOpenId === selectedArticle.id}
                    explanation={explanations[`takeaways:${selectedArticle.id}`]}
                    loading={Boolean(takeawayLoadingIds[selectedArticle.id])}
                    error={takeawayErrors[selectedArticle.id]}
                    onToggle={() => void requestKeyTakeaways(selectedArticle)}
                  />
                  <details className="watch-description" open>
                    <summary>Description</summary>
                    <p>{truncate(selectedArticle.summary, 150)}</p>
                    <p className="ai-summary-label">AI Summary (Generated from RSS headline &amp; snippet)</p>
                    <a href={selectedArticle.link} target="_blank" rel="noopener noreferrer">Read Full Article on {selectedArticle.source} ↗</a>
                  </details>
                  <ClusterSources count={selectedArticle.clusterCount} sources={selectedArticle.clusterSources} primarySource={selectedArticle.source} primaryLink={selectedArticle.link} />
                </div>
              </div>
              <aside className="watch-up-next">
                <h2>Up Next</h2>
                {upNextItems.map(renderUpNext)}
              </aside>
            </section>
          ) : section === "sources" ? (
            <section className="sources-view">
              <div className="special-heading-row"><div><span className="eyebrow">SUBSCRIBED SOURCES</span><h2>Sources</h2></div></div>
              <section className="source-health-panel" aria-label="Feed health">
                <div className="story-section-heading">
                  <div><span className="eyebrow">LIVE DIAGNOSTICS</span><h2>Feed health</h2></div>
                  <span className="story-count">{onlineFeedCount} / {feedHealth.length} online</span>
                </div>
                <FeedHealthList feeds={feedHealth} />
              </section>
              <div className="source-avatar-rail">
                {[...configuredNewsSources, ...configuredVideoSources].map((source) => (
                  <article className="source-avatar-card" key={source}>
                    <span className={`source-circle ${sourceClass(source)}`}>{source.slice(0, 2).toUpperCase()}</span>
                    <strong>{source}</strong>
                    <button className={followedSources.includes(source) ? "following" : ""} onClick={() => toggleFollowSource(source)}>
                      {followedSources.includes(source) ? "Following" : "Follow"}
                    </button>
                  </article>
                ))}
              </div>
              <div className="source-filtered-feed">
                <div className="story-section-heading"><div><span className="eyebrow">YOUR SOURCES</span><h2>Followed feed</h2></div><span className="story-count">{followedSources.length} followed</span></div>
                {(() => {
                  const followedArticles = followedSources.length
                    ? articles.filter((article) => followedSources.includes(article.source) && !dismissedItems.includes(article.id))
                    : articles.filter((article) => !dismissedItems.includes(article.id)).slice(0, 18);
                  const followedVideos = followedSources.length
                    ? videos.filter((video) => followedSources.includes(video.source) && !dismissedItems.includes(video.id))
                    : videos.filter((video) => !dismissedItems.includes(video.id)).slice(0, 8);
                  return followedArticles.length || followedVideos.length ? (
                    <>
                      {followedArticles.length > 0 && (
                        <div className="news-grid">{followedArticles.slice(0, 18).map((article) => (
                          <ArticleCard key={article.id} article={article} saved={savedIds.has(article.id)} liked={likedArticleSet.has(article.id)} counts={getCounts(article.id)} speaking={speakingId === article.id} feedback={shareFeedback === article.id} reducedMotion={Boolean(reduceMotion)}
                            onSave={() => toggleBookmark(article)} onLike={() => toggleArticleLike(article)} onRead={() => openArticle(article)}
                            onNotInterested={() => markNotInterested(article)}
                            onExplain={() => openExplanation(article)} onListen={() => speakText(`${article.title}. ${article.summary}`, article.id)}
                            onShare={() => void shareArticle(article)} />
                        ))}</div>
                      )}
                      {followedVideos.length > 0 && (
                        <div className="video-grid">{followedVideos.slice(0, 12).map((video) => (
                          <VideoCard key={video.id} video={video} onPlay={() => openVideo(video)} counts={getCounts(video.id)}
                            liked={likedVideoSet.has(video.id)} saved={savedVideoSet.has(video.id)}
                            onLike={() => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")}
                            onSave={() => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")}
                            onShare={() => void shareVideo(video)} onNotInterested={() => markNotInterested(video)} />
                        ))}</div>
                      )}
                    </>
                  ) : <div className="empty-panel"><h3>No followed stories yet.</h3><p>Follow a source to personalize this feed.</p></div>;
                })()}
              </div>
            </section>
          ) : section === "you" ? (
            <section className="library-view">
              <div className="library-profile">
                <span className="library-avatar">{user?.name?.charAt(0).toUpperCase() ?? "Y"}</span>
                <div><span className="eyebrow">YOUR TECHTUBE</span><h1>{user?.name ?? "Guest"}<span>.</span></h1><p>{user && !usesLocalFallback ? "Supabase account · local collections are scoped to your account ID." : user ? "Local Device Account / Test Mode · data stays in this browser." : "Guest profile · saved data remains on this browser."}</p></div>
                <button className="button-secondary" onClick={() => openSection("settings")}><Settings size={16} /> Settings</button>
              </div>
              <div className="library-stats"><article><strong>{bookmarks.length + savedVideos.length}</strong><span>Saved</span></article><article><strong>{likedArticles.length + likedVideos.length}</strong><span>Liked</span></article><article><strong>{readingStreak}</strong><span>Day streak</span></article></div>
              <section className="library-section"><div className="story-section-heading"><div><span className="eyebrow">WATCH & READ</span><h2>History</h2></div></div><div className="history-carousel">{videoActivity.length ? videoActivity.map((video) => <VideoCard key={video.id} video={video} onPlay={() => openVideo(video)} counts={getCounts(video.id)} liked={likedVideoSet.has(video.id)} saved={savedVideoSet.has(video.id)} onLike={() => toggleVideoCollection(video, likedVideos, persistLikedVideos, "likes")} onSave={() => toggleVideoCollection(video, savedVideos, persistSavedVideos, "bookmarks")} onShare={() => void shareVideo(video)} onNotInterested={() => markNotInterested(video)} />) : <div className="quiet-empty">Your watched videos will appear here.</div>}</div></section>
              <section className="library-section"><div className="story-section-heading"><div><span className="eyebrow">SAVED FOR LATER</span><h2>Watch & Read Later</h2></div></div><div className="saved-library-grid">{bookmarks.slice(0, 12).length ? bookmarks.slice(0, 12).map((article) => <button className="library-list-item" key={article.id} onClick={() => openArticle(article)}><span>{article.source}</span><strong>{article.title}</strong></button>) : <div className="quiet-empty">Saved stories and videos will appear here.</div>}</div></section>
              <div className="library-links"><button onClick={() => openSection("settings")}><Settings size={18} /> Settings</button><button onClick={() => openSection("settings")}><Activity size={18} /> System Status</button><button onClick={() => void handlePilotFeedback()}><Share2 size={18} /> 10-Day Test Feedback</button></div>
            </section>
          ) : section === "ai-tools" ? (
            <section className="special-section tools-section">
              <div className="eyebrow"><Sparkles size={14} /> BUILT FOR UNDERSTANDING</div>
              <h2>Good tools. Clear thinking<span>.</span></h2>
              <p className="special-intro">Small, thoughtful ways to make the technology news you read more useful.</p>
              <div className="tools-grid">
                <article className="tool-feature">
                  <div className="tool-icon"><Sparkles size={21} /></div>
                  <span className="eyebrow">GEMINI · PLAIN ENGLISH</span>
                  <h3>Translate the technical.</h3>
                  <p>Open any story and choose <b>Explain</b> for a simple three-part summary in English or Hindi / Hinglish.</p>
                  <span className="tool-note">Your personal Settings key is sent only with explain requests; a server key is used when no personal key is saved.</span>
                </article>
                <article className="tool-feature">
                  <div className="tool-icon"><Headphones size={21} /></div>
                  <span className="eyebrow">WEB SPEECH · NO COST</span>
                  <h3>Listen on the move.</h3>
                  <p>Read any headline aloud or play the morning top five using the speech voices already built into your device.</p>
                  <div className="tool-rates" aria-label="Available speech speeds">1× <span>·</span> 1.25× <span>·</span> 1.5×</div>
                </article>
                <article className="tool-feature">
                  <div className="tool-icon"><Share2 size={21} /></div>
                  <span className="eyebrow">ONE TAP · YOUR PEOPLE</span>
                  <h3>Pass the signal along.</h3>
                  <p>Share a story from your phone’s native share sheet, or copy its link if sharing is not available.</p>
                  <span className="tool-note">Works with the apps installed on your device.</span>
                </article>
              </div>
            </section>
          ) : section === "profile" && user ? (
            <section className="special-section profile-section">
              <div className="eyebrow"><UserRound size={14} /> YOUR TECHTUBE PROFILE</div>
              <h2>{user.name}<span>.</span></h2>
              <p className="special-intro">{usesLocalFallback
                ? "Local Device Account (Test Mode — saved on this browser)"
                : `${user.email} · Connected account`}</p>
              <div className="profile-stats">
                <article><BookmarkCheck size={19} /><strong>{bookmarks.length + savedVideos.length}</strong><span>Saved items</span></article>
                <article><Heart size={19} /><strong>{likedArticles.length + likedVideos.length}</strong><span>Liked stories &amp; shots</span></article>
                <article><Activity size={19} /><strong>{readingStreak}</strong><span>Day reading streak</span></article>
              </div>
              <div className="profile-account-card">
                <div>
                  <strong>{usesLocalFallback ? "Local Device Account (Test Mode — saved on this browser)" : "Account connected"}</strong>
                  <p>{usesLocalFallback
                    ? "This test profile is stored only in this browser. It does not authenticate with Google or verify an email address."
                    : "Topic preferences can sync to your account. Saved stories and activity stay on this browser."}</p>
                </div>
                <button className="button-secondary" onClick={requestAccountSync}>
                  <CloudUpload size={16} /> Sync topic preferences
                </button>
              </div>
              <button className="button-secondary profile-signout" onClick={handleSignOut}>
                <LogOut size={16} /> Sign out
              </button>
            </section>
          ) : (
            <section className="special-section settings-section">
              <div className="eyebrow"><Settings size={14} /> YOUR TECHTUBE</div>
              <h2>Make it yours<span>.</span></h2>
              <div className="settings-group">
                <div className="settings-row">
                  <div><strong>Appearance</strong><span>Choose a calm dark or light palette.</span></div>
                  <button className="setting-choice" onClick={() => setThemeAndPersist(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
                    {theme === "dark" ? "Dark" : "Light"}
                  </button>
                </div>
                <div className="settings-row">
                  <div><strong>Reading size</strong><span>Comfortable text for this device.</span></div>
                  {sizeControl}
                </div>
                <div className="settings-row">
                  <div><strong>Speech speed</strong><span>Adjust browser read-aloud playback.</span></div>
                  <label className="setting-choice">
                    <Volume2 size={16} />
                    <select value={speechRate} onChange={(event) => {
                      changeSpeechSpeed(Number(event.target.value));
                    }} aria-label="Speech playback speed">
                      <option value={0.98}>1× · Natural</option><option value={1.25}>1.25×</option><option value={1.5}>1.5×</option>
                    </select>
                  </label>
                </div>
                <div className="settings-row voice-settings-row">
                  <div><strong>Narration voice</strong><span>Recommended female voice · default rate 0.98, pitch 1.03.</span></div>
                  <div className="voice-picker">
                    <label className="setting-choice">
                      <span className="sr-only">Choose narration voice</span>
                      <select
                        value={selectedVoice?.voiceURI ?? ""}
                        onChange={(event) => {
                          if (!persistSpeechVoiceUri(event.target.value)) setStorageWarning("Voice preference could not be saved in this browser.");
                        }}
                      >
                        <option value="">Automatic · Recommended</option>
                        {speechVoices.map((voice) => (
                          <option key={voice.voiceURI} value={voice.voiceURI}>
                            {voiceAccent(voice)} — {voice.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="button-secondary voice-preview" onClick={() => speakText("Hello. This is your TechTube narration preview.", "voice-preview", "Voice preview")}>
                      <Play size={14} /> Preview
                    </button>
                  </div>
                </div>
                <div className="settings-row">
                  <div><strong>Explanation language</strong><span>Used by the Gemini story translator.</span></div>
                  <div className="language-toggle compact" role="group" aria-label="Preferred explanation language">
                    <button className={explainLanguage === "en" ? "language-active" : ""} onClick={() => {
                      if (!persistExplainLanguage("en")) setStorageWarning("Browser storage is unavailable. Your language choice may reset when you leave.");
                    }} aria-pressed={explainLanguage === "en"}>English</button>
                    <button className={explainLanguage === "hi" ? "language-active" : ""} onClick={() => {
                      if (!persistExplainLanguage("hi")) setStorageWarning("Browser storage is unavailable. Your language choice may reset when you leave.");
                    }} aria-pressed={explainLanguage === "hi"}>हिन्दी</button>
                  </div>
                </div>
                <div className="settings-row settings-key-row">
                  <div><strong>Gemini API key</strong><span>Optional. Saved only in this browser and sent only with explain requests.</span></div>
                  <label className="gemini-key-field">
                    <span className="sr-only">Your Gemini API key</span>
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="Paste API key"
                      value={geminiKey}
                      onChange={(event) => {
                        if (!persistGeminiKey(event.target.value)) setStorageWarning("The Gemini key could not be saved in this browser.");
                      }}
                    />
                  </label>
                </div>
              </div>
              {usesLocalFallback && (
                <div className="pilot-test-card">
                  <div>
                    <strong>Local Device Account (Test Mode — saved on this browser)</strong>
                    <p>Your pilot activity stays on this device. Reset clears bookmarks, likes, history, dismissed stories, searches, recommendation activity, review links, preferences, and local profile data.</p>
                  </div>
                  <button className="button-secondary" onClick={resetLocalTestData}>
                    <RefreshCw size={15} /> Reset Local Test Data
                  </button>
                </div>
              )}
              <button className="button-secondary pilot-feedback-button" onClick={() => void handlePilotFeedback()}>
                <Share2 size={16} /> 10-Day Test Feedback / Report Bug
              </button>
              <form className="review-link-card" onSubmit={submitReviewLink}>
                <label htmlFor="review-link-input">
                  <strong>Submit Link for Review</strong>
                  <span>Add a public article or video URL to this device&apos;s private review queue.</span>
                </label>
                <div className="review-link-entry">
                  <input
                    id="review-link-input"
                    type="url"
                    inputMode="url"
                    maxLength={2048}
                    placeholder="https://example.com/tech-story"
                    value={reviewLink}
                    onChange={(event) => setReviewLink(event.target.value)}
                    required
                  />
                  <button className="button-secondary" type="submit"><Plus size={15} /> Add link</button>
                </div>
                {reviewLinks.length > 0 && (
                  <ul className="review-link-list" aria-label="Local review queue">
                    {reviewLinks.map((link) => (
                      <li key={link}>
                        <a href={link} target="_blank" rel="noopener noreferrer">{link}</a>
                        <button type="button" className="icon-action" aria-label={`Remove ${link} from review queue`} onClick={() => removeReviewLink(link)}>
                          <X size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </form>
              <button className="legal-card" onClick={() => setLegalOpen(true)}>
                <span className="legal-card-icon"><ShieldCheck size={20} /></span>
                <span className="legal-card-copy">
                  <strong>Legal, Sources &amp; Privacy</strong>
                  <span>About TechTube, attribution, takedowns, and how your data is stored.</span>
                </span>
                <ArrowUpRight size={18} />
              </button>
              {(storageWarning || pwaError) && (
                <div className="settings-notices">
                  {storageWarning && <p role="status">{storageWarning}</p>}
                  {pwaError && <p role="status">{pwaError}</p>}
                </div>
              )}
              <div className="settings-foot">
                <span><Radio size={15} /> {payload?.activeSources.length ?? 0} / {payload?.newsFeedCount ?? ARTICLE_FEEDS.length} news · {payload?.activeVideoSources.length ?? 0} / {payload?.videoFeedCount ?? VIDEO_FEEDS.length} video feeds online</span>
                <button className="button-secondary" onClick={() => void loadNews(true)}><RefreshCw size={15} /> Refresh sources</button>
              </div>
              <details className="system-feed-status">
                <summary><Activity size={15} /> System Status · {onlineFeedCount} / {feedHealth.length} feeds online</summary>
                <p>{payload?.updatedAt ? `Last feed scan ${relativeTime(payload.updatedAt)}.` : "Feed telemetry is available after the first scan."} Response time is measured per feed request.</p>
                <FeedHealthList feeds={feedHealth} />
              </details>
            </section>
          )}
          </main>
        </div>

        <footer className="site-footer">
          <span><Radio size={14} /> TECHTUBE</span>
          <span>Tech, made easy to discover.</span>
          {payload?.updatedAt && <span>Last scan {new Date(payload.updatedAt).toLocaleString()}</span>}
        </footer>
      </div>

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            className="share-toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            <span>{toastMessage}</span>
            {toastAction && (
              <button className="toast-action" onClick={() => {
                const action = toastAction;
                setToastAction(null);
                setToastMessage(null);
                action.run();
              }}>{toastAction.label}</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {authOpen && (
        <AuthSheet
          onClose={() => setAuthOpen(false)}
          onEmail={signInWithEmail}
          onGoogle={signInWithGoogle}
          onComplete={finishAuth}
          usesLocalFallback={usesLocalFallback}
        />
      )}
      {onboardingOpen && (
        <InterestOnboarding
          selected={onboardingSelection}
          onToggle={toggleOnboardingTopic}
          onComplete={() => finishOnboarding()}
          onSkip={() => finishOnboarding(true)}
        />
      )}

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[
          { id: "home" as Section, label: "Home", icon: Home, action: () => openSection("home") },
          { id: "tech-shots" as Section, label: "Tech Shots", icon: Clapperboard, action: () => openSection("tech-shots") },
          { id: "ai-tools" as Section, label: "AI Brief", icon: Sparkles, action: () => articles.length ? playMorningTopFive() : openSection("ai-tools") },
          { id: "sources" as Section, label: "Sources", icon: ListVideo, action: () => openSection("sources") },
          { id: "you" as Section, label: "You", icon: Library, action: () => openSection("you") },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              className={`mobile-nav-item ${active ? "mobile-nav-active" : ""}`}
              onClick={item.action}
              aria-current={active ? "page" : undefined}
            >
              <span className="mobile-nav-icon"><Icon size={19} strokeWidth={active ? 2.2 : 1.8} /></span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AnimatePresence>
        {explainTarget && (
          <ExplainSheet
            article={explainTarget}
            language={explainLanguage}
            explanation={explanations[explainKey(explainTarget, explainLanguage)] ?? null}
            loading={explainLoading}
            error={explainError}
            onLanguage={(language) => {
              if (!persistExplainLanguage(language)) setStorageWarning("Browser storage is unavailable. Your language choice may reset when you leave.");
              void requestExplanation(explainTarget, language);
            }}
            onClose={() => setExplainTarget(null)}
            onRetry={() => void requestExplanation(explainTarget, explainLanguage)}
          />
        )}
      </AnimatePresence>


      <AnimatePresence>
        {legalOpen && (
          <LegalDialog
            onClose={() => setLegalOpen(false)}
            newsSources={configuredNewsSources}
            videoSources={configuredVideoSources}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
