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

`/api/news` fetches nine RSS news sources and the four YouTube channels below. Feeds refresh on a 15-minute cache window; individual feed failures do not block other sources. Tech Shots automatically play only the shot that is at least 70% visible, muted by default, and unload the player as it leaves view. Sound controls use YouTube player commands without reloading the iframe. The following thumbnail and its already-fetched feed metadata are warmed in advance; desktop shots use a centered 9:16 stage. Article previews are limited to 150 characters and link to their original publishers.

Headlines are cached in the browser for offline reading. The service worker caches the app shell and discovered Next.js static assets, while leaving API and dynamic RSC requests to Next.js. Bookmarks, likes, topic preferences, reading streak, Gemini key, and engagement counters are stored per local profile. The first-visit topic picker powers **For You** ranking; **Latest** remains available at any time.

Profile is guest-first. Until a real provider adapter is configured, email and Google controls create a **Local Device Account (Test Mode — saved on this browser)**; they do not send email or authenticate with Google. The Settings page provides **Reset Local Test Data** and **10-Day Test Feedback / Report Bug** diagnostics. `AuthProvider` accepts an `AuthAdapter` so a Clerk or Supabase integration can be added without changing the app UI; environment variables alone do not enable authentication.

## Gemini explainers (optional)

Create a free key in [Google AI Studio](https://aistudio.google.com/apikey). Either set a server-side key or enter a personal key in **Settings → Gemini API key**.

Server-side key for local development:

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Set `GEMINI_API_KEY=your-google-ai-studio-key` in `.env.local`, save, and restart `npm run dev`. Server keys are never sent to the browser. A personal key entered in Settings is stored in this browser's local storage and sent to `/api/explain` only when requesting an explanation. Avoid using a personal key on a shared device.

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

You can also add `GEMINI_API_KEY` under **Vercel Project → Settings → Environment Variables**, select **Production**, and redeploy. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` are documented placeholders only; no auth provider is currently wired. Never commit `.env.local` or paste a real key into source code.

## Included feeds and features

- News: OpenAI News, Google AI Blog, Hugging Face, MarkTechPost, MIT Technology Review AI, The Verge AI, TechCrunch, Ars Technica, and Hacker News.
- Videos: Fireship, Two Minute Papers, OpenAI, and Google YouTube RSS feeds.
- Mixed discovery feed, breaking-story rail, source/category search, 16:9 watch modal, Up Next, and full-screen vertical Tech Shots.
- Persistent dark/light mode, text size, bookmarks, article/video likes, watch history, topic personalization, and local engagement counters.
- Browser speech with a recommended natural English voice, voice picker, preview, adjustable speed, and floating mini-player.
- Guest-first local profiles and a provider adapter seam for Clerk/Supabase; no login wall.
- Native share with clipboard fallback, and Gemini explainers in English or Hindi/Hinglish.
- Installable PWA manifest, home-screen icons, safe-area layouts, and offline news caching.
- Original cyan-indigo TechTube identity, publisher attribution, and Legal, Sources & Privacy information in Settings.
