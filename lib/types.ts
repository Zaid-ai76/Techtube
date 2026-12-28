export type NewsCategory =
  | "New AI Tools"
  | "Future Tech"
  | "Big Launches"
  | "AI & Tech";

export type Article = {
  id: string;
  title: string;
  link: string;
  source: string;
  summary: string;
  image: string | null;
  publishedAt: string | null;
  category: NewsCategory;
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
};

export type NewsPayload = {
  articles: Article[];
  videos: VideoStory[];
  activeSources: string[];
  activeVideoSources: string[];
  errors: string[];
  updatedAt: string;
};

export type ExplanationLanguage = "en" | "hi";

export type Explanation = {
  bullets: string[];
  language: ExplanationLanguage;
};
