import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

type TtsRequest = { text?: unknown };

function jsonError(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

function browserFallback() {
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-TTS-Fallback": "browser",
    },
  });
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character] ?? character);
}

export async function POST(request: Request) {
  const key = process.env.AZURE_SPEECH_KEY?.trim();
  const region = process.env.AZURE_SPEECH_REGION?.trim();

  let body: TtsRequest;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonError("Request body must be a JSON object.", 400);
    }
    body = parsed as TtsRequest;
  } catch {
    return jsonError("Request body must be valid JSON.", 400);
  }
  if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 8_000) {
    return jsonError("Provide narration text between 1 and 8,000 characters.", 400);
  }
  if (!key || !region || !/^[a-z0-9]+$/i.test(region) || key.length > 512) {
    return browserFallback();
  }

  const configuredVoice = process.env.AZURE_SPEECH_VOICE?.trim();
  const voice = configuredVoice && /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z]+Neural$/.test(configuredVoice)
    ? configuredVoice
    : "en-US-AriaNeural";
  const locale = voice.slice(0, 5);
  const ssml = `<speak version="1.0" xml:lang="${locale}"><voice name="${voice}">${escapeXml(body.text)}</voice></speak>`;

  try {
    const response = await fetch(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        },
        body: ssml,
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      return browserFallback();
    }
    const audio = await response.arrayBuffer();
    if (!audio.byteLength || audio.byteLength > 8_000_000) {
      return browserFallback();
    }
    return new Response(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return browserFallback();
  }
}
