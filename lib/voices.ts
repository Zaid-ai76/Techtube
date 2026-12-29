const PREFERRED_FEMALE_NAMES = [
  "microsoft aria",
  "microsoft sonia",
  "google uk english female",
  "samantha",
  "karen",
  "zira",
  "ava",
  "jenny",
  "aria",
  "sonia",
  "google us english",
];

const LIKELY_FEMALE_NAMES = [
  "aria", "sonia", "samantha", "karen", "zira", "heera", "ava", "jenny", "june",
  "sara", "susan", "allison", "joanna", "kathy", "victoria", "moira",
];

function voiceScore(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  const preferredIndex = PREFERRED_FEMALE_NAMES.findIndex((preferred) => name.includes(preferred));
  let score = preferredIndex >= 0 ? 1_000 - preferredIndex * 50 : 0;
  if (LIKELY_FEMALE_NAMES.some((candidate) => name.includes(candidate))) score += 100;
  if (/\bfemale\b|\bwoman\b/.test(name)) score += 100;
  if (/natural|neural|enhanced|online/.test(name)) score += 80;
  if (/^en-(us|gb|in)\b/i.test(voice.lang)) score += 25;
  if (voice.default) score += 5;
  return score;
}

export function rankNarrationVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const englishVoices = voices.filter((voice) => /^en\b/i.test(voice.lang));
  const likelyFemaleVoices = englishVoices.filter((voice) => {
    const name = voice.name.toLowerCase();
    return (
      LIKELY_FEMALE_NAMES.some((candidate) => name.includes(candidate)) ||
      /\bfemale\b|\bwoman\b|\bfeminine\b/.test(name)
    );
  });
  return [...(likelyFemaleVoices.length ? likelyFemaleVoices : englishVoices)]
    .sort((left, right) => voiceScore(right) - voiceScore(left));
}

export function chooseNarrationVoice(
  voices: SpeechSynthesisVoice[],
  preferredUri?: string,
): SpeechSynthesisVoice | null {
  const ranked = rankNarrationVoices(voices);
  return ranked.find((voice) => voice.voiceURI === preferredUri) ?? ranked[0] ?? voices[0] ?? null;
}

export function voiceAccent(voice: SpeechSynthesisVoice): string {
  const locale = voice.lang.toLowerCase();
  if (locale.startsWith("en-gb")) return "UK English";
  if (locale.startsWith("en-in")) return "Indian English";
  if (locale.startsWith("en-us")) return "US English";
  return "English";
}
