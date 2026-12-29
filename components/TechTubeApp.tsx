"use client";

import Image from "next/image";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookmarkCheck,
  Check,
  CirclePlay,
  Clapperboard,
  Copyright,
  Cpu,
  Headphones,
  Heart,
  Home,
  Languages,
  LoaderCircle,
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
  Sparkles,
  Sun,
  TrendingUp,
  Video,
  Volume2,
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
} from "react";
import type {
  Article,
  ExplanationLanguage,
  NewsPayload,
  VideoStory,
} from "@/lib/types";

type Theme = "dark" | "light";
type TextScale = "small" | "normal" | "large";
type Section = "home" | "tech-shots" | "ai-tools" | "saved" | "settings";
type NewsTab = "All" | "Videos" | "AI Tools" | "Future Tech" | "Big Launches";
type SortOrder = "newest" | "oldest";

const NEWS_TABS: NewsTab[] = [
  "All",
  "Videos",
  "AI Tools",
  "Future Tech",
  "Big Launches",
];
const SOURCE_NAMES = [
  "OpenAI News",
  "Google AI Blog",
  "Hugging Face",
  "MarkTechPost",
  "MIT Technology Review AI",
  "The Verge AI",
  "TechCrunch",
  "Ars Technica",
  "Hacker News",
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
};
const EMPTY_ARTICLES: Article[] = [];
const EMPTY_VIDEOS: VideoStory[] = [];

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
    (record.publishedAt === null || typeof record.publishedAt === "string") &&
    (record.channelAvatar === undefined || record.channelAvatar === null || typeof record.channelAvatar === "string");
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
  return [1, 1.25, 1.5].includes(rate) ? rate : 1;
}

function parseExplanationLanguage(value: string): ExplanationLanguage {
  return value === "hi" ? "hi" : "en";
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
  const response = await fetch("/api/news", {
    method: refresh ? "POST" : "GET",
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

function ArticleCard({
  article,
  saved,
  speaking,
  feedback,
  reducedMotion,
  onSave,
  onExplain,
  onListen,
  onShare,
}: {
  article: Article;
  saved: boolean;
  speaking: boolean;
  feedback: boolean;
  reducedMotion: boolean;
  onSave: () => void;
  onExplain: () => void;
  onListen: () => void;
  onShare: () => void;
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
          <a href={article.link} target="_blank" rel="noopener noreferrer">
            {article.title}
          </a>
        </h3>
        <p className="news-summary">
          {article.summary
            ? truncate(article.summary, 150)
            : "Open the story for the full report and context."}
        </p>
        <a className="article-full-link" href={article.link} target="_blank" rel="noopener noreferrer">
          Read Full Article on {article.source} <ArrowUpRight size={15} />
        </a>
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
}: {
  video: VideoStory;
  onPlay: () => void;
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

function TechShotsFeed({
  videos,
  likedIds,
  savedIds,
  onLike,
  onSave,
  onShare,
  onListen,
  onWatch,
  onExit,
}: {
  videos: VideoStory[];
  likedIds: Set<string>;
  savedIds: Set<string>;
  onLike: (video: VideoStory) => void;
  onSave: (video: VideoStory) => void;
  onShare: (video: VideoStory) => void;
  onListen: (video: VideoStory) => void;
  onWatch: (video: VideoStory) => void;
  onExit: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !videos.length) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-reel-id]"));
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const mostVisible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
        if (mostVisible) {
          const nextId = (mostVisible.target as HTMLElement).dataset.reelId ?? null;
          setActiveId(nextId);
          setPlayingId((current) => current === nextId ? current : null);
        }
      },
      { root, threshold: [0.35, 0.6, 0.8] },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [videos]);

  return (
    <div className="tech-shots-screen" ref={rootRef} aria-label="Tech Shots">
      <button className="tech-shots-exit" onClick={onExit} aria-label="Back to home">
        <X size={21} strokeWidth={2} /> <span>Tech Shots</span>
      </button>
      {videos.map((video) => {
        const active = activeId === video.id;
        const playing = active && playingId === video.id;
        return (
          <article className="reel-item" key={video.id} data-reel-id={video.id}>
            {playing ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.videoId)}`}
                title={`${video.title} — ${video.source}`}
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : (
              <button
                className="reel-poster"
                onClick={() => {
                  setActiveId(video.id);
                  setPlayingId(video.id);
                  onWatch(video);
                }}
                aria-label={`Play ${video.title}`}
              >
                <Image
                  src={video.thumbnail}
                  alt=""
                  fill
                  unoptimized
                  sizes="100vw"
                  priority={active}
                />
                <span className="reel-play-button"><Play size={26} fill="currentColor" /></span>
              </button>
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
            </div>
            <div className="reel-action-rail" aria-label="Video actions">
              <motion.button
                whileTap={{ scale: 0.78 }}
                onClick={() => onLike(video)}
                aria-label={likedIds.has(video.id) ? "Unlike video" : "Like video"}
                aria-pressed={likedIds.has(video.id)}
              >
                <Heart size={25} strokeWidth={2} fill={likedIds.has(video.id) ? "currentColor" : "none"} />
                <span>{likedIds.has(video.id) ? "Liked" : "Like"}</span>
              </motion.button>
              <button onClick={() => onSave(video)} aria-label={savedIds.has(video.id) ? "Remove saved video" : "Save video"} aria-pressed={savedIds.has(video.id)}>
                {savedIds.has(video.id) ? <BookmarkCheck size={24} /> : <Bookmark size={24} />}
                <span>{savedIds.has(video.id) ? "Saved" : "Save"}</span>
              </button>
              <button onClick={() => onShare(video)} aria-label="Share video"><Share2 size={24} /><span>Share</span></button>
              <button onClick={() => onListen(video)} aria-label="Listen to video title"><Headphones size={24} /><span>Listen</span></button>
              <a href={video.link} target="_blank" rel="noopener noreferrer" aria-label="Open on YouTube">
                <ArrowUpRight size={24} />
                <span>Open on YouTube ↗</span>
              </a>
            </div>
          </article>
        );
      })}
      {!videos.length && <div className="tech-shots-empty">No videos are available right now.</div>}
    </div>
  );
}

function VideoPlayer({
  video,
  videos,
  onClose,
  onExplain,
  onSelect,
}: {
  video: VideoStory;
  videos: VideoStory[];
  onClose: () => void;
  onExplain: (video: VideoStory) => void;
  onSelect: (video: VideoStory) => void;
}) {
  return (
    <AnimatePresence>
      <motion.div
        className="modal-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.section
          className="video-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-dialog-title"
          initial={{ opacity: 0, y: 32, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
          onClick={(event) => event.stopPropagation()}
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 110) onClose();
          }}
        >
          <div className="modal-grabber" aria-hidden="true" />
          <div className="modal-heading">
            <div>
              <span className="modal-eyebrow">YOUTUBE VIDEO · SOURCE: {video.source}</span>
              <h2 id="video-dialog-title">{video.title}</h2>
            </div>
            <button className="icon-action close-action" onClick={onClose} aria-label="Close video player">
              <X size={20} />
            </button>
          </div>
          <div className="video-frame">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.videoId)}`}
              title={`${video.title} — ${video.source}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
          <a className="external-video-link" href={video.link} target="_blank" rel="noopener noreferrer">
            Open on YouTube ↗ <ArrowUpRight size={15} />
          </a>
          <button className="button-secondary video-explain-button" onClick={() => onExplain(video)}>
            <Sparkles size={16} /> AI Explain in Simple English / Hindi
          </button>
          <div className="up-next-list">
            <h3>Up next</h3>
            {videos.filter((item) => item.id !== video.id).slice(0, 4).map((item) => (
              <button key={item.id} className="up-next-item" onClick={() => onSelect(item)}>
                <span className="up-next-thumb">
                  <Image src={item.thumbnail} alt="" fill unoptimized sizes="120px" />
                  <CirclePlay size={22} />
                </span>
                <span><strong>{item.title}</strong><small>{item.source} · {relativeTime(item.publishedAt)}</small></span>
              </button>
            ))}
          </div>
        </motion.section>
      </motion.div>
    </AnimatePresence>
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

function LegalDialog({ onClose }: { onClose: () => void }) {
  const newsSources = SOURCE_NAMES;
  const videoSources = ["Fireship", "Two Minute Papers", "OpenAI", "Google"];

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
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ type: "spring", damping: 28, stiffness: 280 }}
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
              <p>Bookmarks, likes, watch history, preferences, and any optional Gemini API key you enter are stored in this browser&apos;s localStorage. TechTube does not use third-party advertising or ad-tracking tools. If you request an AI explanation, the selected story&apos;s headline and short RSS snippet are sent to Gemini.</p>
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
  const [payload, setPayload] = useState<NewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [theme, persistTheme] = usePersistentValue(STORAGE_KEYS.theme, "dark", parseTheme);
  const [textScale, persistTextScale] = usePersistentValue(STORAGE_KEYS.textScale, "normal", parseTextScale);
  const [bookmarks, persistBookmarks] = usePersistentValue(STORAGE_KEYS.bookmarks, EMPTY_ARTICLES, parseBookmarks, JSON.stringify);
  const [savedVideos, persistSavedVideos] = usePersistentValue(STORAGE_KEYS.savedVideos, [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [likedVideos, persistLikedVideos] = usePersistentValue(STORAGE_KEYS.likedVideos, [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [watchHistory, persistWatchHistory] = usePersistentValue(STORAGE_KEYS.watchHistory, [] as VideoStory[], parseVideoStories, JSON.stringify);
  const [geminiKey, persistGeminiKey] = usePersistentValue(STORAGE_KEYS.geminiKey, "", (value) => value);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("home");
  const [activeTab, setActiveTab] = useState<NewsTab>("All");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("All sources");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [visibleCount, setVisibleCount] = useState(18);
  const [selectedVideo, setSelectedVideo] = useState<VideoStory | null>(null);
  const [explainTarget, setExplainTarget] = useState<Article | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [speechRate, persistSpeechRate] = usePersistentValue(STORAGE_KEYS.speechRate, 1, parseSpeechRate);
  const [explainLanguage, persistExplainLanguage] = usePersistentValue(STORAGE_KEYS.explainLanguage, "en", parseExplanationLanguage);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [pwaError, setPwaError] = useState<string | null>(null);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const loadNews = useCallback(async (manual = false) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    if (manual) setRefreshing(true);
    setLoadError(null);
    if (!manual) setLoading(true);
    try {
      setPayload(await requestNews(controller.signal, manual));
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        setLoadError("The news scan took too long. Try refreshing again.");
      } else {
        setLoadError(error instanceof Error ? error.message : "The news scan failed.");
      }
    } finally {
      window.clearTimeout(timer);
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    void requestNews(controller.signal)
      .then((data) => {
        if (!active) return;
        setLoadError(null);
        setPayload(data);
      })
      .catch((error: unknown) => {
        if (!active) return;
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
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      setPwaError("Could not enable offline support. TechTube still works online.");
    });
  }, []);

  useEffect(() => {
    if (!explainTarget && !selectedVideo && !legalOpen) return;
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
  }, [explainTarget, legalOpen, selectedVideo]);

  useEffect(() => () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const articles = payload?.articles ?? EMPTY_ARTICLES;
  const videos = payload?.videos ?? EMPTY_VIDEOS;
  const savedIds = useMemo(() => new Set(bookmarks.map((article) => article.id)), [bookmarks]);
  const savedVideoSet = useMemo(() => new Set(savedVideos.map((video) => video.id)), [savedVideos]);
  const likedVideoSet = useMemo(() => new Set(likedVideos.map((video) => video.id)), [likedVideos]);
  const videoActivity = useMemo(
    () => [...new Map(
      [...watchHistory, ...likedVideos, ...savedVideos].map((video) => [video.id, video]),
    ).values()],
    [likedVideos, savedVideos, watchHistory],
  );
  const freshArticles = useMemo(
    () => articles.filter(isRecent),
    [articles],
  );
  const topArticles = freshArticles.length ? freshArticles.slice(0, 8) : articles.slice(0, 5);
  const availableSources = useMemo(
    () => Array.from(new Set([...(payload?.activeSources ?? []), ...SOURCE_NAMES])),
    [payload?.activeSources],
  );

  const visibleArticles = useMemo(() => {
    let list = section === "saved" ? [...bookmarks] : [...articles];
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
        `${article.title} ${article.summary} ${article.source}`.toLowerCase().includes(needle),
      );
    }
    list.sort((left, right) => {
      const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
      const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
      return sortOrder === "newest" ? rightTime - leftTime : leftTime - rightTime;
    });
    return list;
  }, [activeTab, articles, bookmarks, search, section, sortOrder, sourceFilter]);
  const visibleVideos = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...videos]
      .filter((video) => sourceFilter === "All sources" || video.source === sourceFilter)
      .filter((video) => !needle || `${video.title} ${video.summary} ${video.source}`.toLowerCase().includes(needle))
      .sort((left, right) => {
        const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
        const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
        return sortOrder === "newest" ? rightTime - leftTime : leftTime - rightTime;
      });
  }, [search, sortOrder, sourceFilter, videos]);

  const setThemeAndPersist = (nextTheme: Theme) => {
    if (!persistTheme(nextTheme)) setStorageWarning("Browser storage is unavailable. Your theme may reset when you leave.");
  };

  const setScaleAndPersist = (nextScale: TextScale) => {
    if (!persistTextScale(nextScale)) setStorageWarning("Browser storage is unavailable. Your text size may reset when you leave.");
  };

  const toggleBookmark = (article: Article) => {
    const next = savedIds.has(article.id)
      ? bookmarks.filter((saved) => saved.id !== article.id)
      : [article, ...bookmarks];
    if (persistBookmarks(next)) {
      setStorageWarning(null);
    } else {
      setStorageWarning("Bookmarks could not be saved to this browser. They will remain until this tab closes.");
    }
  };

  const toggleVideoCollection = (
    video: VideoStory,
    current: VideoStory[],
    persist: (value: VideoStory[]) => boolean,
  ) => {
    const next = current.some((item) => item.id === video.id)
      ? current.filter((item) => item.id !== video.id)
      : [video, ...current];
    if (persist(next)) setStorageWarning(null);
    else setStorageWarning("Video activity could not be saved to this browser.");
  };

  const recordVideoWatch = (video: VideoStory) => {
    const next = [video, ...watchHistory.filter((item) => item.id !== video.id)].slice(0, 30);
    if (!persistWatchHistory(next)) setStorageWarning("Watch history could not be saved to this browser.");
  };

  const openVideo = (video: VideoStory) => {
    recordVideoWatch(video);
    setSelectedVideo(video);
  };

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

  const speakText = (text: string, id: string) => {
    if (!("speechSynthesis" in window)) {
      setLoadError("Text-to-speech is not available in this browser.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = speechRate;
    utterance.onstart = () => {
      if (speechRef.current !== utterance) return;
      setSpeakingId(id);
      setSpeechPaused(false);
      setLoadError(null);
    };
    utterance.onend = () => {
      if (speechRef.current !== utterance) return;
      setSpeakingId(null);
      setSpeechPaused(false);
    };
    utterance.onerror = () => {
      if (speechRef.current !== utterance) return;
      setSpeakingId(null);
      setSpeechPaused(false);
    };
    window.speechSynthesis.cancel();
    speechRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  const toggleSpeechPlayback = () => {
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
    speechRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeakingId(null);
    setSpeechPaused(false);
  };

  const playMorningTopFive = () => {
    const topFive = articles.slice(0, 5);
    if (!topFive.length) return;
    const script = `Your TechTube morning top five. ${topFive
      .map((article, index) => `Number ${index + 1}. ${article.title}. ${article.summary}`)
      .join(". ")}`;
    speakText(script, "morning-top-five");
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
    setExplainTarget(article);
    void requestExplanation(article, explainLanguage);
  };

  const shareArticle = async (article: Article) => {
    const explanation = explanations[explainKey(article, explainLanguage)];
    const text = `${article.title}\n${article.link}${explanation ? `\n\n${explanation}` : ""}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: article.title,
          text: explanation ? `${article.title}\n\n${explanation}` : article.title,
          url: article.link,
        });
      } else {
        await navigator.clipboard.writeText(text);
      }
      setShareFeedback(article.id);
      window.setTimeout(() => setShareFeedback((current) => current === article.id ? null : current), 2_000);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(text);
        setShareFeedback(article.id);
        window.setTimeout(() => setShareFeedback(null), 2_000);
      } catch {
        setLoadError("Sharing is unavailable. Copy the article link from its source page.");
      }
    }
  };

  const shareVideo = async (video: VideoStory) => {
    try {
      if (navigator.share) {
        await navigator.share({ title: video.title, text: `${video.title} · ${video.source}`, url: video.link });
      } else {
        await navigator.clipboard.writeText(`${video.title}\n${video.link}`);
      }
      setShareFeedback(video.id);
      window.setTimeout(() => setShareFeedback((current) => current === video.id ? null : current), 2_000);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(`${video.title}\n${video.link}`);
        setShareFeedback(video.id);
        window.setTimeout(() => setShareFeedback(null), 2_000);
      } catch {
        setLoadError("Sharing is unavailable. Open the video on YouTube to copy its link.");
      }
    }
  };

  const openSection = (nextSection: Section) => {
    setSection(nextSection);
    if (nextSection === "home") setActiveTab("All");
  };

  const navItems: { id: Section; label: string; icon: typeof Home }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "tech-shots", label: "Tech Shots", icon: Clapperboard },
    { id: "ai-tools", label: "AI Tools", icon: Sparkles },
    { id: "saved", label: "Saved", icon: Bookmark },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const setCategoryTab = (tab: NewsTab) => {
    setActiveTab(tab);
    setSection("home");
    setVisibleCount(18);
  };
  const isSavedView = section === "saved";
  const showNewsSection = section === "home" || isSavedView;

  const themeToggle = (
    <button
      className="header-icon-button"
      onClick={() => setThemeAndPersist(theme === "dark" ? "light" : "dark")}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
    >
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );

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
          <button className="brand-lockup" onClick={() => openSection("home")} aria-label="TechTube home">
            <Image src="/techtube-logo.svg" alt="" width={40} height={40} className="brand-mark" />
            <span className="brand-copy">
              <span className="brand-name">TechTube</span>
              <span className="brand-subtitle">TECH · NEWS · VIDEO</span>
            </span>
          </button>
          <nav className="desktop-nav" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  className={`desktop-nav-item ${section === item.id ? "nav-active" : ""}`}
                  onClick={() => openSection(item.id)}
                >
                  <Icon size={16} />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="header-tools">
            <button
              className="header-icon-button"
              onClick={() => {
                openSection("home");
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              aria-label="Search stories"
              title="Search"
            >
              <Search size={19} strokeWidth={2} />
            </button>
            <button
              className="header-icon-button"
              onClick={() => {
                openSection("home");
                window.requestAnimationFrame(() => document.getElementById("trending-title")?.scrollIntoView({ behavior: "smooth" }));
              }}
              aria-label="View breaking stories"
              title="Breaking"
            >
              <Bell size={19} strokeWidth={2} />
            </button>
            {themeToggle}
          </div>
        </header>

        <main className="main-content">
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
                <span className="speech-label">{speakingId === "morning-top-five" ? "Morning Top 5" : "Reading story"}</span>
                <button className="speech-control" onClick={toggleSpeechPlayback} aria-label={speechPaused ? "Resume speech" : "Pause speech"}>
                  {speechPaused ? <Play size={16} /> : <Pause size={16} />}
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

                  {!isSavedView && activeTab === "All" && videos.length > 0 && (
                    <section className="home-video-shelf" aria-labelledby="creator-picks-title">
                      <div className="section-heading">
                        <div>
                          <div className="eyebrow"><CirclePlay size={14} /> FROM YOUR FAVORITE CREATORS</div>
                          <h2 id="creator-picks-title">Creator picks</h2>
                        </div>
                        <button className="text-link-button" onClick={() => setCategoryTab("Videos")}>See all videos <ArrowUpRight size={14} /></button>
                      </div>
                      <div className="video-grid">
                        {visibleVideos.slice(0, 2).map((video) => (
                          <VideoCard key={video.id} video={video} onPlay={() => openVideo(video)} />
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
                </section>
              )}

              <section className="stories-section" aria-label={isSavedView ? "Saved stories" : `${activeTab} stories`}>
                <div className="story-section-heading">
                  <div>
                    <span className="eyebrow">{isSavedView ? "YOUR COLLECTION" : "THE LATEST"}</span>
                    <h2>{isSavedView ? "Saved stories" : activeTab === "All" ? "Fresh from the frontier" : activeTab}</h2>
                  </div>
                  <span className="story-count">
                    {loading && !payload ? "Scanning feeds…" : activeTab === "Videos" ? `${visibleVideos.length} videos` : `${visibleArticles.length} ${visibleArticles.length === 1 ? "story" : "stories"}`}
                  </span>
                </div>

                {loading && !payload ? (
                  <div className="news-grid">
                    {Array.from({ length: 6 }, (_, index) => <ArticleSkeleton key={index} index={index} />)}
                  </div>
                ) : activeTab === "Videos" ? (
                  visibleVideos.length ? (
                    <div className="video-grid">
                      {visibleVideos.map((video) => <VideoCard key={video.id} video={video} onPlay={() => openVideo(video)} />)}
                    </div>
                  ) : (
                    <div className="empty-panel">
                      <span className="empty-icon"><Video size={23} /></span>
                      <h3>No matching videos.</h3>
                      <p>Try another search or check back after the next feed refresh.</p>
                    </div>
                  )
                ) : visibleArticles.length ? (
                  <>
                    <div className="news-grid">
                      {visibleArticles.slice(0, visibleCount).map((article) => (
                        <ArticleCard
                          key={article.id}
                          article={article}
                          saved={savedIds.has(article.id)}
                          speaking={speakingId === article.id}
                          feedback={shareFeedback === article.id}
                          reducedMotion={Boolean(reduceMotion)}
                          onSave={() => toggleBookmark(article)}
                          onExplain={() => openExplanation(article)}
                          onListen={() => {
                            if (speakingId === article.id) toggleSpeechPlayback();
                            else {
                              const explanation = explanations[explainKey(article, explainLanguage)];
                              speakText(
                                `${article.title}. ${article.summary}${explanation ? `. Simple explanation. ${explanation}` : ""}`,
                                article.id,
                              );
                            }
                          }}
                          onShare={() => void shareArticle(article)}
                        />
                      ))}
                    </div>
                    {visibleCount < visibleArticles.length && (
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
                      {videoActivity.map((video) => <VideoCard key={video.id} video={video} onPlay={() => openVideo(video)} />)}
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
              videos={videos}
              likedIds={likedVideoSet}
              savedIds={savedVideoSet}
              onLike={(video) => toggleVideoCollection(video, likedVideos, persistLikedVideos)}
              onSave={(video) => toggleVideoCollection(video, savedVideos, persistSavedVideos)}
              onShare={(video) => void shareVideo(video)}
              onListen={(video) => speakText(`${video.title}. ${video.summary}`, `video:${video.id}`)}
              onWatch={recordVideoWatch}
              onExit={() => openSection("home")}
            />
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
                      if (!persistSpeechRate(Number(event.target.value))) setStorageWarning("Browser storage is unavailable. Speech speed may reset when you leave.");
                    }} aria-label="Speech playback speed">
                      <option value={1}>1×</option><option value={1.25}>1.25×</option><option value={1.5}>1.5×</option>
                    </select>
                  </label>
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
                <span><Radio size={15} /> {payload?.activeSources.length ?? 0} / 9 news feeds online</span>
                <button className="button-secondary" onClick={() => void loadNews(true)}><RefreshCw size={15} /> Refresh sources</button>
              </div>
            </section>
          )}
        </main>

        <footer className="site-footer">
          <span><Radio size={14} /> TECHTUBE</span>
          <span>Tech, made easy to discover.</span>
          {payload?.updatedAt && <span>Last scan {new Date(payload.updatedAt).toLocaleString()}</span>}
        </footer>
      </div>

      <AnimatePresence>
        {shareFeedback && (
          <motion.div
            className="share-toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            Shared or copied to clipboard
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              className={`mobile-nav-item ${active ? "mobile-nav-active" : ""}`}
              onClick={() => openSection(item.id)}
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
        {selectedVideo && (
          <VideoPlayer
            video={selectedVideo}
            videos={videos}
            onClose={() => setSelectedVideo(null)}
            onExplain={explainVideo}
            onSelect={(video) => openVideo(video)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {legalOpen && <LegalDialog onClose={() => setLegalOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
