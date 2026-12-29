import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

type EmbeddingRequest = {
  text?: unknown;
  profileId?: unknown;
  contentId?: unknown;
  source?: unknown;
};

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return jsonResponse({ error: "GEMINI_API_KEY is not configured." }, 503);

  let body: EmbeddingRequest;
  try {
    body = await request.json() as EmbeddingRequest;
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400);
  }
  if (
    typeof body.text !== "string" ||
    !body.text.trim() ||
    body.text.length > 4_000 ||
    typeof body.contentId !== "string" ||
    !body.contentId.trim() ||
    body.contentId.length > 256 ||
    (body.profileId !== undefined &&
      (typeof body.profileId !== "string" || body.profileId.length > 256)) ||
    (body.source !== undefined && (typeof body.source !== "string" || body.source.length > 128))
  ) {
    return jsonResponse({ error: "Provide valid story text and identifiers." }, 400);
  }

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: "models/gemini-embedding-001",
          content: { parts: [{ text: body.text }] },
          taskType: "RETRIEVAL_DOCUMENT",
        }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );
    if (!response.ok) return jsonResponse({ error: `Gemini embeddings returned HTTP ${response.status}.` }, 502);
    const result = await response.json() as { embedding?: { values?: unknown } };
    const embedding = result.embedding?.values;
    if (
      !Array.isArray(embedding) ||
      embedding.length === 0 ||
      !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
    ) {
      return jsonResponse({ error: "Gemini returned an invalid embedding." }, 502);
    }

    let synced = false;
    const rpc = process.env.SUPABASE_VECTOR_SYNC_RPC?.trim();
    if (rpc) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
      if (!supabaseUrl || !anonKey || !/^[a-z][a-z0-9_]*$/i.test(rpc)) {
        return jsonResponse({ error: "Configure Supabase URL, anon key, and a valid vector-sync RPC name together." }, 503);
      }
      const base = new URL(supabaseUrl);
      if (base.protocol !== "https:" && base.hostname !== "localhost") {
        return jsonResponse({ error: "Supabase URL must use HTTPS." }, 503);
      }
      const syncResponse = await fetch(new URL(`/rest/v1/rpc/${rpc}`, base), {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          profile_id: typeof body.profileId === "string" ? body.profileId : null,
          content_id: body.contentId,
          embedding,
          metadata: {
            source: typeof body.source === "string" ? body.source : null,
          },
        }),
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!syncResponse.ok) {
        return jsonResponse({ error: `Supabase vector sync returned HTTP ${syncResponse.status}.` }, 502);
      }
      synced = true;
    }

    return jsonResponse({ embedding, model: "gemini-embedding-001", synced });
  } catch {
    return jsonResponse({ error: "The embedding provider could not be reached." }, 502);
  }
}
