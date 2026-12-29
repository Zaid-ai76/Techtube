export type NewsCategory =
  | "New AI Tools"
  | "Future Tech"
  | "Big Launches"
  | "AI & Tech";

export type NewsTopic =
  | "AI"
  | "Mobile"
  | "Gadgets"
  | "Coding"
  | "Startups"
  | "Cybersecurity"
  | "Space";

export type StoryPlatform = "web" | "youtube" | "social" | "community";
export type FreshnessTier = "live" | "cached" | "beta";

export type StoryClusterSource = {
  source: string;
  platform: StoryPlatform;
  title: string;
  link: string;
  publishedAt: string | null;
};

export type Article = {
  id: string;
  title: string;
  link: string;
  source: string;
  summary: string;
  image: string | null;
  publishedAt: string | null;
  category: NewsCategory;
  topic?: NewsTopic;
  platform?: StoryPlatform;
  freshnessTier?: FreshnessTier;
  clusterId?: string;
  clusterPrimaryId?: string;
  clusterCount?: number;
  clusterSources?: StoryClusterSource[];
};

export type VideoStory = {
  id: string;
  videoId: string;
  title: string;
  link: string;
  source: string;
  channelAvatar?: string | null;
  summary: string;
  thumbnail: string;
  publishedAt: string | null;
  topic?: NewsTopic;
  platform?: StoryPlatform;
  freshnessTier?: FreshnessTier;
  clusterId?: string;
  clusterPrimaryId?: string;
  clusterCount?: number;
  clusterSources?: StoryClusterSource[];
};

export type FeedHealth = {
  source: string;
  kind: "news" | "video";
  status: "online" | "error";
  lastSyncedAt: string;
  latencyMs: number;
  error?: string;
};

export type NewsPayload = {
  articles: Article[];
  videos: VideoStory[];
  activeSources: string[];
  activeVideoSources: string[];
  newsSourceNames: string[];
  videoSourceNames: string[];
  newsFeedCount: number;
  videoFeedCount: number;
  feedHealth: FeedHealth[];
  errors: string[];
  updatedAt: string;
};

export type ExplanationLanguage = "en" | "hi";

export type Explanation = {
  bullets: string[];
  language: ExplanationLanguage;
};
