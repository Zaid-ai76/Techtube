# TechTube

TechTube is an installable, mobile-first Next.js PWA for technology news, creator videos, vertical Tech Shots, watch history, browser read-aloud, and optional Gemini explainers. It uses the App Router, TypeScript, Tailwind CSS, Lucide icons, and Framer Motion. The original Streamlit prototype remains in `app.py`.

## Run locally on Windows

Open PowerShell in this project folder:

```powershell
node --version
npm --version
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To validate and run the production server:

```powershell
npm run typecheck
npm run lint
npm run build
npm run start
```

`/api/news` loads the RSS and YouTube channel catalog in `lib/news-feeds.ts`; optional RSSHub and YouTube API connectors can extend it. Feeds refresh on a 15-minute cache window; individual feed failures do not block other sources. Tech Shots automatically play only the shot that is at least 70% visible, muted by default, and unload the player as it leaves view. Sound controls use YouTube player commands without reloading the iframe. The following thumbnail and its already-fetched feed metadata are warmed in advance; desktop shots use a centered 9:16 stage. Article previews are limited to 150 characters and link to their original publishers.

Headlines are cached in the browser for offline reading. The service worker caches the app shell and discovered Next.js static assets, while leaving API and dynamic RSC requests to Next.js. Bookmarks, likes, topic preferences, reading streak, Gemini key, follows, and engagement counters are stored per guest or authenticated user profile in this browser. The first-visit topic picker powers **For You** ranking; **Latest** remains available at any time.

Profile is guest-first. Without both Supabase public configuration values, email and Google controls create a **Local Device Account (Test Mode — saved on this browser)**; they do not send email or authenticate with Google. With Supabase configured, the same sheet sends email magic links and starts Google OAuth. Bookmarks, likes, followed sources, and feedback preferences use a per-user browser-storage namespace; guests can always keep browsing. The Settings page provides **Reset Local Test Data** and **10-Day Test Feedback / Report Bug** diagnostics.

## Gemini explainers (optional)

Create a free key in [Google AI Studio](https://aistudio.google.com/apikey). Either set a server-side key or enter a personal key in **Settings → Gemini API key**.

Server-side key for local development:

```powershell
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
```

Set the required values in `.env.local`, save, and restart `npm run dev`. The command above leaves an existing `.env.local` untouched. Server keys are never sent to the browser. A personal key entered in Settings is stored in this browser's local storage and sent to `/api/explain` only when requesting an explanation. Avoid using a personal key on a shared device.

## Supabase Auth and optional vector sync

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` or the Vercel project settings. The public key value may be either a legacy anon JWT or a newer `sb_publishable_...` key. These are public client credentials; never use a `service_role` key in this app. If either value is absent or the auth service rejects the key, TechTube keeps the guest-first local account path available.

In the Supabase Dashboard:

1. Enable Email under **Authentication → Providers** and configure its magic-link template.
2. Enable Google under **Authentication → Providers** and add your Google OAuth client credentials. In Google Cloud, use Supabase's displayed callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) as the authorized redirect URI.
3. Add `http://localhost:3000` and `https://techtube-theta.vercel.app` under **Authentication → URL Configuration → Redirect URLs**. Set the production site URL to `https://techtube-theta.vercel.app`.
4. For optional embedding sync, apply `supabase/migrations/20261229_pgvector_embeddings.sql` and set `SUPABASE_VECTOR_SYNC_RPC=sync_recommendation_embedding`. Sync uses the signed-in user's access token and RLS; without it, embeddings remain in that user's local browser profile and ranking falls back to local topic signals.

Email sign-in sends a magic link; Google sign-in redirects to the provider and returns to the app root. Bookmarks, likes, follows, reading history, and dismissals remain in browser storage scoped by Supabase user ID. Topic interests can sync to the signed-in user's metadata; optional vector sync stores embeddings under RLS. Neither feature uploads the reading collections.

## Deploy for free on Vercel

```powershell
npm install --global vercel
vercel login
vercel
vercel --prod
```

Follow the CLI prompts and choose the default Next.js settings. To configure Gemini on Vercel:

```powershell
vercel env add GEMINI_API_KEY production
vercel --prod
```

You can add `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Vercel Project → Settings → Environment Variables**, select **Production**, and redeploy. Add `SUPABASE_VECTOR_SYNC_RPC=sync_recommendation_embedding` only after applying the migration above. `YOUTUBE_API_KEY` and `AZURE_SPEECH_KEY` / `AZURE_SPEECH_REGION` are optional; RSS/YouTube feeds and browser speech retain their local fallbacks when these are absent or unavailable. Never commit `.env.local` or paste a real key into source code.

## Included feeds and features

- News: OpenAI News, Google AI Blog, Hugging Face, MarkTechPost, MIT Technology Review AI, The Verge AI, TechCrunch, Ars Technica, Hacker News, WIRED, Engadget, ZDNET, 9to5Mac, 9to5Google, BleepingComputer, The Hacker News, TechRadar, and Space.com.
- Videos: Fireship, Two Minute Papers, OpenAI, Google, Marques Brownlee, Linus Tech Tips, The Verge, Dave2D, NetworkChuck, and Computerphile.
- Mixed discovery feed, breaking-story rail, source/category search, 16:9 watch modal, Up Next, and full-screen vertical Tech Shots.
- Persistent dark/light mode, text size, bookmarks, article/video likes, watch history, topic personalization, and local engagement counters.
- Browser speech with a recommended natural English voice, voice picker, preview, adjustable speed, and floating mini-player; the five-story briefing queues stories with play/pause/skip.
- Guest-first Local Device Accounts or optional Supabase email magic-link and Google OAuth; no login wall.
- Native share with clipboard fallback, and Gemini explainers in English or Hindi/Hinglish.
- Installable PWA manifest, home-screen icons, safe-area layouts, and offline news caching.
- Original cyan-indigo TechTube identity, publisher attribution, and Legal, Sources & Privacy information in Settings.
