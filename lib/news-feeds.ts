import type { NewsTopic, StoryPlatform } from "@/lib/types";

type ArticleFeed = {
  source: string;
  url: string;
  topic: NewsTopic;
  platform?: StoryPlatform;
};

type VideoFeed = {
  source: string;
  url: string;
  topic: NewsTopic;
  platform?: StoryPlatform;
};

export const ARTICLE_FEEDS = [
  { source: "OpenAI News", url: "https://openai.com/news/rss.xml", topic: "AI" },
  {
    source: "Google AI Blog",
    url: "https://blog.google/innovation-and-ai/technology/ai/rss/",
    topic: "AI",
  },
  { source: "Hugging Face", url: "https://huggingface.co/blog/feed.xml", topic: "AI" },
  { source: "MarkTechPost", url: "https://www.marktechpost.com/feed/", topic: "AI" },
  {
    source: "MIT Technology Review AI",
    url: "https://www.technologyreview.com/topic/artificial-intelligence/feed/",
    topic: "AI",
  },
  {
    source: "The Verge AI",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    topic: "AI",
  },
  { source: "TechCrunch", url: "https://techcrunch.com/feed/", topic: "Startups" },
  {
    source: "Ars Technica",
    url: "https://feeds.arstechnica.com/arstechnica/index",
    topic: "Coding",
  },
  { source: "Hacker News", url: "https://hnrss.org/frontpage", topic: "Coding", platform: "community" },
  { source: "WIRED", url: "https://www.wired.com/feed/rss", topic: "Gadgets" },
  { source: "Engadget", url: "https://www.engadget.com/rss.xml", topic: "Gadgets" },
  { source: "ZDNET", url: "https://www.zdnet.com/news/rss.xml", topic: "Gadgets" },
  { source: "9to5Mac", url: "https://9to5mac.com/feed/", topic: "Mobile" },
  { source: "9to5Google", url: "https://9to5google.com/feed/", topic: "Mobile" },
  {
    source: "BleepingComputer",
    url: "https://www.bleepingcomputer.com/feed/",
    topic: "Cybersecurity",
  },
  {
    source: "The Hacker News",
    url: "https://feeds.feedburner.com/TheHackersNews",
    topic: "Cybersecurity",
  },
  { source: "TechRadar", url: "https://www.techradar.com/rss", topic: "Gadgets" },
  { source: "Space.com", url: "https://www.space.com/feeds/all", topic: "Space" },
] satisfies readonly ArticleFeed[];

export const VIDEO_FEEDS = [
  {
    source: "Fireship",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA",
    topic: "Coding",
  },
  {
    source: "Two Minute Papers",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCbfYPyITQ-7l4upoX8nvctg",
    topic: "AI",
  },
  {
    source: "OpenAI",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCXZCJLdBC09xxGZ6gcdrc6A",
    topic: "AI",
  },
  {
    source: "Google",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCK8sQmJBp8GCxrOtXWBpyEA",
    topic: "AI",
  },
  {
    source: "Marques Brownlee",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ",
    topic: "Mobile",
  },
  {
    source: "Linus Tech Tips",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCXuqSBlHAE6Xw-yeJA0Tunw",
    topic: "Gadgets",
  },
  {
    source: "The Verge",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCddiUEpeqJcYeBxX1IVBKvQ",
    topic: "Gadgets",
  },
  {
    source: "Dave2D",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UCVYamHliCI9rw1tHR1xbkfw",
    topic: "Gadgets",
  },
  {
    source: "NetworkChuck",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC9x0AN7BWHpCDHSm9NiJFJQ",
    topic: "Coding",
  },
  {
    source: "Computerphile",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC9-y-6csu5WGm29I7JiwpnA",
    topic: "Coding",
  },
] satisfies readonly VideoFeed[];

export const NEWS_SOURCE_NAMES = ARTICLE_FEEDS.map((feed) => feed.source);
export const VIDEO_SOURCE_NAMES = VIDEO_FEEDS.map((feed) => feed.source);
