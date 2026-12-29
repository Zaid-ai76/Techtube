import { NextResponse } from "next/server";
import { getNews } from "@/lib/news";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";
  const payload = await getNews(forceRefresh);
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": forceRefresh
        ? "no-store, max-age=0"
        : "public, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}

export async function POST() {
  const payload = await getNews(true);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
