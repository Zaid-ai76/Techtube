export const TOPIC_OPTIONS = [
  { id: "ai", label: "AI" },
  { id: "mobile", label: "Mobile" },
  { id: "gadgets", label: "Gadgets" },
  { id: "coding", label: "Coding" },
  { id: "startups", label: "Startups" },
  { id: "cybersecurity", label: "Cybersecurity" },
  { id: "space", label: "Space" },
] as const;

export type TopicId = (typeof TOPIC_OPTIONS)[number]["id"];

const TOPIC_TERMS: Record<TopicId, RegExp> = {
  ai: /\b(ai|artificial intelligence|machine learning|llm|model|neural|openai|chatgpt)\b/i,
  mobile: /\b(mobile|phone|android|iphone|smartphone|ios|tablet|app)\b/i,
  gadgets: /\b(gadget|device|chip|hardware|apple|samsung|laptop|wearable|robot)\b/i,
  coding: /\b(code|coding|programming|developer|github|software|open source|javascript|python)\b/i,
  startups: /\b(startup|venture|funding|company|founder|acquisition|ipo|investor)\b/i,
  cybersecurity: /\b(security|cyber|breach|vulnerability|malware|privacy|hacker|ransomware)\b/i,
  space: /\b(space|nasa|satellite|rocket|orbit|moon|mars|astronomy|spacex)\b/i,
};

export type TopicScores = Partial<Record<TopicId, number>>;

export function getTopicsForText(text: string): TopicId[] {
  return TOPIC_OPTIONS
    .filter((topic) => TOPIC_TERMS[topic.id].test(text))
    .map((topic) => topic.id);
}

export function lowerTopicScores(scores: TopicScores, text: string, amount = 2): TopicScores {
  const next = { ...scores };
  getTopicsForText(text).forEach((topic) => {
    const updated = Math.max(0, (next[topic] ?? 0) - amount);
    if (updated === 0) delete next[topic];
    else next[topic] = updated;
  });
  return next;
}

export function rankByTopicAffinity<T extends { title: string; summary: string; publishedAt: string | null }>(
  items: T[],
  scores: TopicScores,
  mode: "for-you" | "latest",
  order: "newest" | "oldest" = "newest",
  sourcePenalties: Record<string, number> = {},
): T[] {
  return [...items].sort((left, right) => {
    const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
    const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
    const sourceScore = (item: T) => {
      const source = "source" in item && typeof item.source === "string" ? item.source : "";
      return sourcePenalties[source] ?? 0;
    };
    if (mode === "for-you") {
      const affinity = (item: T) => getTopicsForText(`${item.title} ${item.summary}`)
        .reduce((total, topic) => total + (scores[topic] ?? 0), 0);
      const scoreDifference = affinity(right) - affinity(left);
      if (scoreDifference) return scoreDifference;
    }
    const sourceDifference = sourceScore(left) - sourceScore(right);
    if (sourceDifference) return sourceDifference;
    return order === "newest" ? rightTime - leftTime : leftTime - rightTime;
  });
}
