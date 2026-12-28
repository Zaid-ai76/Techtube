import { NextResponse } from "next/server";
import { getNews } from "@/lib/news";

export const revalidate = 900;

export async function GET() {
  const payload = await getNews();
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}

export async function POST() {
  const payload = await getNews(true);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
