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
  gadgets: /\b(gadgets?|device|chip|hardware|apple|samsung|laptop|wearable|robot)\b/i,
  coding: /\b(code|coding|programming|developer|github|software|open source|javascript|python)\b/i,
  startups: /\b(startups?|venture|funding|company|founder|acquisition|ipo|investor)\b/i,
  cybersecurity: /\b(cybersecurity|security|cyber|breach|vulnerability|malware|privacy|hacker|ransomware)\b/i,
  space: /\b(space|nasa|satellite|rocket|orbit|moon|mars|astronomy|spacex)\b/i,
};

export type TopicScores = Partial<Record<TopicId, number>>;

export const BEHAVIOR_EVENT_WEIGHTS = {
  open: 1,
  dwell_qualified: 3,
  quick_skip: -2,
  ai_or_tts: 4,
  like: 5,
  bookmark: 5,
  not_interested: -8,
} as const;

export type BehaviorEventType = keyof typeof BEHAVIOR_EVENT_WEIGHTS;
export type BehaviorEvent = {
  id: string;
  type: BehaviorEventType;
  contentId: string;
  source: string;
  topics: TopicId[];
  occurredAt: number;
};

export type BehaviorProfile = {
  topicScores: TopicScores;
  sourceTrust: Record<string, number>;
  sourcePenalties: Record<string, number>;
  quickSkipByContent: Record<string, number>;
};

const MAX_BEHAVIOR_EVENTS = 400;
const BEHAVIOR_HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000;

export function parseBehaviorEvents(value: string): BehaviorEvent[] {
  try {
    const stored: unknown = JSON.parse(value);
    if (!Array.isArray(stored)) return [];
    return stored.flatMap((entry): BehaviorEvent[] => {
      if (!entry || typeof entry !== "object") return [];
      const event = entry as Record<string, unknown>;
      if (
        typeof event.id !== "string" ||
        typeof event.contentId !== "string" ||
        typeof event.source !== "string" ||
        typeof event.occurredAt !== "number" ||
        !Number.isFinite(event.occurredAt) ||
        typeof event.type !== "string" ||
        !Object.prototype.hasOwnProperty.call(BEHAVIOR_EVENT_WEIGHTS, event.type)
      ) return [];
      const topics = Array.isArray(event.topics)
        ? event.topics.filter((topic): topic is TopicId =>
          typeof topic === "string" && TOPIC_OPTIONS.some((option) => option.id === topic),
        )
        : [];
      return [{
        id: event.id,
        type: event.type as BehaviorEventType,
        contentId: event.contentId,
        source: event.source,
        topics,
        occurredAt: event.occurredAt,
      }];
    }).slice(-MAX_BEHAVIOR_EVENTS);
  } catch {
    return [];
  }
}

export function appendBehaviorEvent(
  events: BehaviorEvent[],
  event: BehaviorEvent,
): BehaviorEvent[] {
  return [...events, event].slice(-MAX_BEHAVIOR_EVENTS);
}

export function deriveBehaviorProfile(
  events: BehaviorEvent[],
  now = Date.now(),
): BehaviorProfile {
  const topicScores: TopicScores = {};
  const sourceTrust: Record<string, number> = {};
  const sourcePenalties: Record<string, number> = {};
  const quickSkipByContent: Record<string, number> = {};
  events.forEach((event) => {
    const age = Math.max(0, now - event.occurredAt);
    const decay = Math.pow(0.5, age / BEHAVIOR_HALF_LIFE_MS);
    const value = BEHAVIOR_EVENT_WEIGHTS[event.type] * decay;
    event.topics.forEach((topic) => {
      topicScores[topic] = (topicScores[topic] ?? 0) + value;
    });
    if (value > 0) sourceTrust[event.source] = (sourceTrust[event.source] ?? 0) + value;
    if (value < 0) sourcePenalties[event.source] = (sourcePenalties[event.source] ?? 0) - value;
    if (event.type === "quick_skip") {
      quickSkipByContent[event.contentId] = (quickSkipByContent[event.contentId] ?? 0) + decay * 2;
    }
  });
  return { topicScores, sourceTrust, sourcePenalties, quickSkipByContent };
}

export type FeedRankingOptions = {
  seenIds?: ReadonlySet<string>;
  shuffleSeed?: number;
  behaviorProfile?: BehaviorProfile;
  now?: number;
  tasteEmbedding?: readonly number[];
  storyEmbeddings?: Readonly<Record<string, readonly number[]>>;
  semanticWeight?: number;
};

export function cosineSimilarity(
  left: readonly number[] | undefined,
  right: readonly number[] | undefined,
): number {
  if (!left || !right || left.length === 0 || left.length !== right.length) return 0;
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index];
    const rightValue = right[index];
    if (!Number.isFinite(leftValue) || !Number.isFinite(rightValue)) return 0;
    dot += leftValue * rightValue;
    leftNorm += leftValue * leftValue;
    rightNorm += rightValue * rightValue;
  }
  if (leftNorm === 0 || rightNorm === 0) return 0;
  return dot / Math.sqrt(leftNorm * rightNorm);
}

export function deriveTasteEmbedding(
  events: BehaviorEvent[],
  storyEmbeddings: Readonly<Record<string, readonly number[]>>,
  now = Date.now(),
): number[] | null {
  const firstVector = events
    .map((event) => storyEmbeddings[event.contentId])
    .find((vector) => vector && vector.length > 0 && vector.every(Number.isFinite));
  if (!firstVector) return null;

  const aggregate = Array.from({ length: firstVector.length }, () => 0);
  let totalWeight = 0;
  events.forEach((event) => {
    const vector = storyEmbeddings[event.contentId];
    if (!vector || vector.length !== aggregate.length || !vector.every(Number.isFinite)) return;
    const age = Math.max(0, now - event.occurredAt);
    const decay = Math.pow(0.5, age / BEHAVIOR_HALF_LIFE_MS);
    const weight = BEHAVIOR_EVENT_WEIGHTS[event.type] * decay;
    vector.forEach((value, index) => {
      aggregate[index] += value * weight;
    });
    totalWeight += Math.abs(weight);
  });
  if (totalWeight === 0) return null;
  return aggregate.map((value) => value / totalWeight);
}

function seededOrder(id: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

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

export function rankByTopicAffinity<T extends { id: string; title: string; summary: string; publishedAt: string | null }>(
  items: T[],
  scores: TopicScores,
  mode: "for-you" | "latest",
  order: "newest" | "oldest" = "newest",
  sourcePenalties: Record<string, number> = {},
  options: FeedRankingOptions = {},
): T[] {
  const now = options.now ?? Date.now();
  const semanticScores = new Map<string, number>();
  if (options.tasteEmbedding && options.storyEmbeddings) {
    const weight = options.semanticWeight ?? 3;
    items.forEach((item) => {
      semanticScores.set(
        item.id,
        cosineSimilarity(options.tasteEmbedding, options.storyEmbeddings?.[item.id]) * weight,
      );
    });
  }
  return [...items].sort((left, right) => {
    const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
    const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
    if (options.seenIds) {
      const seenDifference =
        Number(options.seenIds.has(left.id)) - Number(options.seenIds.has(right.id));
      if (seenDifference) return seenDifference;
    }
    const sourceScore = (item: T) => {
      const source = "source" in item && typeof item.source === "string" ? item.source : "";
      return (sourcePenalties[source] ?? 0) * 2 +
        (options.behaviorProfile?.sourcePenalties[source] ?? 0) -
        (options.behaviorProfile?.sourceTrust[source] ?? 0);
    };
    if (mode === "for-you") {
      const affinity = (item: T) => getTopicsForText(
        `${item.title} ${item.summary} ${"topic" in item && typeof item.topic === "string" ? item.topic : ""}`,
      )
        .reduce((total, topic) => total + (scores[topic] ?? 0), 0);
      const freshness = (item: T) => {
        const time = item.publishedAt ? Date.parse(item.publishedAt) : 0;
        const age = Math.max(0, now - (Number.isFinite(time) ? time : 0));
        return Math.exp(-age / (3 * 24 * 60 * 60 * 1000)) * 2;
      };
      const score = (item: T) =>
        affinity(item) + freshness(item) - sourceScore(item) + (semanticScores.get(item.id) ?? 0);
      const scoreDifference = score(right) - score(left);
      if (scoreDifference) return scoreDifference;
    }
    const sourceDifference = sourceScore(left) - sourceScore(right);
    if (sourceDifference) return sourceDifference;
    if (options.shuffleSeed !== undefined) {
      const leftHour = Math.floor(leftTime / 3_600_000);
      const rightHour = Math.floor(rightTime / 3_600_000);
      if (leftHour === rightHour) {
        return seededOrder(left.id, options.shuffleSeed) -
          seededOrder(right.id, options.shuffleSeed);
      }
    }
    return order === "newest" ? rightTime - leftTime : leftTime - rightTime;
  });
}

export function diversifyFeed<T extends { id: string; source: string }>(
  ranked: T[],
  seenIds: ReadonlySet<string>,
  sourceTrust: Record<string, number>,
  maxConsecutive = 2,
  discoveryEvery = 6,
): T[] {
  const remaining = [...ranked];
  const result: T[] = [];
  while (remaining.length) {
    let nextIndex = 0;
    if (discoveryEvery > 0 && result.length > 0 && result.length % discoveryEvery === discoveryEvery - 1) {
      const recentSources = new Set(result.slice(-maxConsecutive).map((item) => item.source));
      const discoveryIndex = remaining.findIndex((item) =>
        !seenIds.has(item.id) &&
        !recentSources.has(item.source) &&
        (sourceTrust[item.source] ?? 0) <= 0,
      );
      if (discoveryIndex >= 0) nextIndex = discoveryIndex;
    }
    const recent = result.slice(-maxConsecutive);
    if (recent.length === maxConsecutive && recent.every((item) => item.source === recent[0].source)) {
      const variedIndex = remaining.findIndex((item) => item.source !== recent[0].source);
      if (variedIndex >= 0) nextIndex = variedIndex;
    }
    result.push(remaining.splice(nextIndex, 1)[0]);
  }
  return result;
}

export function rankTechShots<T extends {
  id: string;
  source: string;
  publishedAt: string | null;
}>(
  items: T[],
  quickSkipByContent: Record<string, number>,
  seed: number,
): T[] {
  const ranked = [...items].sort((left, right) => {
    const skipDifference =
      (quickSkipByContent[left.id] ?? 0) - (quickSkipByContent[right.id] ?? 0);
    if (skipDifference) return skipDifference;
    const leftTime = left.publishedAt ? Date.parse(left.publishedAt) : 0;
    const rightTime = right.publishedAt ? Date.parse(right.publishedAt) : 0;
    const leftHour = Math.floor(leftTime / 3_600_000);
    const rightHour = Math.floor(rightTime / 3_600_000);
    if (leftHour === rightHour) {
      const tieBreak = seededOrder(left.id, seed) - seededOrder(right.id, seed);
      if (tieBreak) return tieBreak;
    }
    return rightTime - leftTime;
  });
  return diversifyFeed(ranked, new Set(), {}, 1, 0);
}
