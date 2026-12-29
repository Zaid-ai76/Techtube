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

`/api/news` fetches nine RSS news sources and the four YouTube channels below. Feeds refresh on a 15-minute cache window; individual feed failures do not block other sources. Tech Shots mount a privacy-enhanced YouTube player only for the visible, selected video. Article previews are limited to 150 characters and link to their original publishers.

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

You can also add `GEMINI_API_KEY` under **Vercel Project → Settings → Environment Variables**, select **Production**, and redeploy. Never commit `.env.local` or paste a real key into source code.

## Included feeds and features

- News: OpenAI News, Google AI Blog, Hugging Face, MarkTechPost, MIT Technology Review AI, The Verge AI, TechCrunch, Ars Technica, and Hacker News.
- Videos: Fireship, Two Minute Papers, OpenAI, and Google YouTube RSS feeds.
- Mixed discovery feed, breaking-story rail, source/category search, 16:9 watch modal, Up Next, and full-screen vertical Tech Shots.
- Persistent dark/light mode, text size, bookmarks, video likes/saves, watch history, and preferred AI explanation language.
- Browser speech, native share with clipboard fallback, and Gemini explainers in English or Hindi/Hinglish.
- Installable PWA manifest, home-screen icons, safe-area layouts, and offline shell caching.
- Original cyan-indigo TechTube identity, publisher attribution, and Legal, Sources & Privacy information in Settings.
