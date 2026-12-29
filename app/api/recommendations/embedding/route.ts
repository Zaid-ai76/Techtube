import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

type EmbeddingRequest = {
  text?: unknown;
  profileId?: unknown;
  contentId?: unknown;
  source?: unknown;
  tasteEmbedding?: unknown;
};

const EMBEDDING_MODEL = "gemini-embedding-2";

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

export async function POST(request: Request) {
  const suppliedKey = request.headers.get("x-gemini-api-key")?.trim();
  const apiKey = suppliedKey || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return jsonResponse({ error: "GEMINI_API_KEY is not configured." }, 503);
  if (apiKey.length > 512) return jsonResponse({ error: "Gemini API key is too long." }, 400);

  let body: EmbeddingRequest;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ error: "Request body must be a JSON object." }, 400);
    }
    body = parsed as EmbeddingRequest;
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
  if (
    body.tasteEmbedding !== undefined &&
    body.tasteEmbedding !== null &&
    (!Array.isArray(body.tasteEmbedding) ||
      body.tasteEmbedding.length !== 768 ||
      !body.tasteEmbedding.every((value) => typeof value === "number" && Number.isFinite(value)))
  ) {
    return jsonResponse({ error: "Taste embeddings must contain 768 finite numbers." }, 400);
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model: `models/${EMBEDDING_MODEL}`,
          content: { parts: [{ text: `title: none | text: ${body.text}` }] },
          outputDimensionality: 768,
        }),
        signal: AbortSignal.timeout(20_000),
        cache: "no-store",
      },
    );
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 4_000);
      console.error("[api/recommendations/embedding] Gemini embedContent failed", {
        model: EMBEDDING_MODEL,
        status: response.status,
        detail,
      });
      return jsonResponse({ error: `Gemini embeddings returned HTTP ${response.status}.` }, 502);
    }
    const result = await response.json() as { embedding?: { values?: unknown } };
    const embedding = result.embedding?.values;
    if (
      !Array.isArray(embedding) ||
      embedding.length !== 768 ||
      !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
    ) {
      return jsonResponse({ error: "Gemini returned an invalid embedding." }, 502);
    }

    let synced = false;
    let syncStatus: "not_configured" | "guest_local" | "synced" | "error" = "not_configured";
    let syncError: string | undefined;
    const rpc = process.env.SUPABASE_VECTOR_SYNC_RPC?.trim();
    if (rpc) {
      const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
      if (!accessToken || typeof body.profileId !== "string") {
        syncStatus = "guest_local";
      } else if (!supabaseUrl || !anonKey || !/^[a-z][a-z0-9_]*$/i.test(rpc)) {
        syncStatus = "error";
        syncError = "Supabase vector sync configuration is incomplete.";
      } else {
        try {
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.profileId)) {
            throw new Error("A Supabase-authenticated profile ID is required.");
          }
          const base = new URL(supabaseUrl);
          if (base.protocol !== "https:" && base.hostname !== "localhost") {
            throw new Error("Supabase URL must use HTTPS.");
          }
          const syncResponse = await fetch(new URL(`/rest/v1/rpc/${rpc}`, base), {
            method: "POST",
            headers: {
              apikey: anonKey,
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              p_profile_id: body.profileId,
              p_content_id: body.contentId,
              p_embedding: `[${embedding.join(",")}]`,
              p_taste_embedding: Array.isArray(body.tasteEmbedding)
                ? `[${body.tasteEmbedding.join(",")}]`
                : null,
              p_source: typeof body.source === "string" ? body.source : null,
            }),
            signal: AbortSignal.timeout(10_000),
            cache: "no-store",
          });
          if (syncResponse.status === 401 || syncResponse.status === 403) {
            syncStatus = "guest_local";
          } else if (!syncResponse.ok) {
            throw new Error(`Supabase vector sync returned HTTP ${syncResponse.status}.`);
          } else {
            synced = true;
            syncStatus = "synced";
          }
        } catch (error) {
          syncStatus = "error";
          syncError = error instanceof Error ? error.message : "Supabase vector sync failed.";
        }
      }
    }

    return jsonResponse({
      embedding,
      model: EMBEDDING_MODEL,
      synced,
      syncStatus,
      ...(syncError ? { syncError } : {}),
    });
  } catch (error) {
    console.error("[api/recommendations/embedding] Gemini embedding request failed", {
      model: EMBEDDING_MODEL,
      detail: error instanceof Error ? error.message : "Unknown Gemini error",
    });
    return jsonResponse({ error: "The embedding provider could not be reached." }, 502);
  }
}
