import calendar
import hashlib
import html
import json
import math
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlparse

import feedparser
import requests
import streamlit as st


FEEDS = {
    "OpenAI News": "https://openai.com/news/rss.xml",
    "Google AI Blog": "https://blog.google/innovation-and-ai/technology/ai/rss/",
    "Hugging Face": "https://huggingface.co/blog/feed.xml",
    "MarkTechPost": "https://www.marktechpost.com/feed/",
    "MIT Technology Review AI": "https://www.technologyreview.com/topic/artificial-intelligence/feed/",
    "The Verge AI": "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    "TechCrunch": "https://techcrunch.com/feed/",
    "Ars Technica": "https://feeds.arstechnica.com/arstechnica/index",
    "Hacker News": "https://hnrss.org/frontpage",
}

CATEGORY_TERMS = {
    "New AI Tools": (
        "ai tool", "new model", "open source model", "assistant", "chatbot",
        "agent", "released", "release", "available now", "launches",
    ),
    "Future Tech": (
        "quantum", "robot", "robotics", "breakthrough", "research",
        "discovery", "brain-computer", "fusion", "space", "future",
    ),
    "Big Launches": (
        "launch", "announces", "announced", "unveils", "unveiled",
        "introduces", "introduced", "debut", "rolls out", "now available",
    ),
}

SOURCE_COLORS = {
    "OpenAI News": ("#8ee7c1", "#17372f"),
    "Google AI Blog": ("#a9c5ff", "#202e50"),
    "Hugging Face": ("#ffd36e", "#46391b"),
    "MarkTechPost": ("#d5a5ff", "#382450"),
    "MIT Technology Review AI": ("#ff9b9b", "#482626"),
    "The Verge AI": ("#f3a5db", "#482b41"),
    "TechCrunch": ("#b1e877", "#2d411b"),
    "Ars Technica": ("#ffbc7b", "#49331e"),
    "Hacker News": ("#ffad78", "#49301f"),
}

BOOKMARKS_PATH = Path(__file__).with_name("bookmarks.json")
FEED_STORY_LIMIT = 50
INITIAL_PAGE_SIZE = 12
GEMINI_URL = (
    "https://generativelanguage.googleapis.com/v1beta/"
    "models/gemini-2.5-flash:generateContent"
)

st.set_page_config(
    page_title="Tech Radar — Intelligence for what’s next",
    page_icon="◉",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap');
    :root {
      color-scheme: dark;
      --bg: #090b0f;
      --panel: #11151c;
      --panel-raised: #151a22;
      --line: rgba(180, 195, 220, .12);
      --ink: #edf1f7;
      --muted: #8d98a9;
      --accent: #b6f36b;
      --accent-strong: #d3ff91;
    }
    html, body, [class*="css"] { font-family: 'DM Sans', sans-serif; }
    .stApp {
      color: var(--ink);
      background:
        radial-gradient(ellipse at 82% -20%, rgba(84, 121, 71, .18), transparent 38%),
        radial-gradient(ellipse at 3% 15%, rgba(71, 89, 127, .12), transparent 32%),
        var(--bg);
    }
    #MainMenu, footer, [data-testid="stToolbar"], [data-testid="stDecoration"] { display: none !important; }
    header[data-testid="stHeader"] { height: 0; background: transparent; }
    .block-container { max-width: 1440px; padding: 1.15rem 2.4rem 4rem !important; }
    [data-testid="stSidebar"] {
      background: rgba(14, 17, 22, .96);
      border-right: 1px solid var(--line);
    }
    [data-testid="stSidebar"] > div:first-child { padding-top: 1.4rem; }
    h1, h2, h3 { font-family: 'Space Grotesk', sans-serif !important; color: var(--ink); }
    .topbar { display:flex; align-items:center; gap:.7rem; margin:.2rem 0 1.4rem; }
    .brand-mark {
      display:flex; align-items:center; justify-content:center; width:34px; height:34px;
      border:1px solid rgba(182,243,107,.36); border-radius:11px;
      background:rgba(182,243,107,.08); color:var(--accent); font-size:1.05rem;
    }
    .brand-name { font-family:'Space Grotesk',sans-serif; font-size:.84rem; font-weight:700; letter-spacing:.14em; }
    .brand-sub { color:var(--muted); font-size:.73rem; margin-left:.1rem; }
    .hero {
      display:flex; justify-content:space-between; align-items:flex-end; gap:1rem;
      padding:1.35rem 0 1.2rem; border-top:1px solid var(--line);
    }
    .eyebrow {
      color:var(--accent); font-family:'DM Mono',monospace; text-transform:uppercase;
      letter-spacing:.18em; font-size:.7rem; font-weight:500;
    }
    .hero-title {
      font-family:'Space Grotesk',sans-serif; font-size:clamp(2.4rem,6vw,4.2rem);
      font-weight:700; letter-spacing:-.065em; line-height:.98; margin:.5rem 0 .65rem;
    }
    .hero-title span { color:var(--accent); }
    .hero-copy { color:var(--muted); font-size:.95rem; max-width:560px; line-height:1.6; }
    .live-line { display:flex; align-items:center; gap:.5rem; color:var(--muted); font-size:.75rem; white-space:nowrap; padding-bottom:.25rem; }
    .live-dot { height:7px; width:7px; background:#a7ec62; border-radius:50%; box-shadow:0 0 12px rgba(167,236,98,.7); }
    .section-label {
      color:#768295; font-family:'DM Mono',monospace; text-transform:uppercase;
      font-size:.67rem; letter-spacing:.13em; margin:.75rem 0 .65rem;
    }
    .metric-card {
      height:100%; min-height:94px; border:1px solid var(--line); border-radius:14px;
      padding:1rem 1.05rem; background:linear-gradient(145deg,rgba(24,29,38,.85),rgba(15,18,24,.82));
      backdrop-filter:blur(16px);
    }
    .metric-label { color:var(--muted); font-size:.74rem; margin-bottom:.55rem; }
    .metric-value { color:var(--ink); font-family:'Space Grotesk',sans-serif; font-size:1.65rem; line-height:1; font-weight:600; }
    .metric-detail { color:#6f7a8a; font-size:.68rem; margin-top:.4rem; }
    .featured-card {
      display:flex; flex-direction:column; justify-content:center; min-height:155px;
      border-radius:16px; border:1px solid rgba(182,243,107,.2);
      background:linear-gradient(105deg,rgba(35,51,31,.55),rgba(19,24,27,.9) 50%,rgba(18,23,31,.92));
      padding:1.15rem 1.35rem; margin:.2rem 0 1.15rem;
    }
    .featured-label { color:var(--accent); font-family:'DM Mono',monospace; letter-spacing:.12em; font-size:.66rem; }
    .featured-title { font-family:'Space Grotesk',sans-serif; font-weight:600; font-size:1.18rem; line-height:1.4; margin:.52rem 0 .45rem; }
    .featured-meta { color:var(--muted); font-size:.75rem; }
    .feed-card {
      min-height:250px; height:100%; display:flex; flex-direction:column;
      border:1px solid var(--line); border-radius:16px; padding:1.1rem 1.1rem .95rem;
      margin:0 0 .15rem; background:linear-gradient(145deg,rgba(23,28,37,.9),rgba(16,19,25,.92));
      box-shadow:0 8px 26px rgba(0,0,0,.12); transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease;
    }
    .feed-card:hover { transform:translateY(-3px); border-color:rgba(182,243,107,.3); box-shadow:0 16px 34px rgba(0,0,0,.24); }
    .feed-meta { display:flex; align-items:center; flex-wrap:wrap; gap:.45rem; margin-bottom:.72rem; color:var(--muted); font-size:.69rem; }
    .source-badge { border:1px solid color-mix(in srgb,var(--source-color) 25%,transparent); background:var(--source-bg); color:var(--source-color); border-radius:999px; padding:.22rem .55rem; font-weight:600; }
    .fresh-badge { color:#d5ff9b; background:rgba(182,243,107,.1); border:1px solid rgba(182,243,107,.25); border-radius:999px; padding:.2rem .5rem; font-family:'DM Mono',monospace; font-size:.61rem; letter-spacing:.025em; animation:fresh-pulse 2.2s ease-out infinite; }
    @keyframes fresh-pulse { 0%,100% { box-shadow:0 0 0 0 rgba(182,243,107,0); } 50% { box-shadow:0 0 0 4px rgba(182,243,107,.07); } }
    .feed-title { font-family:'Space Grotesk',sans-serif; color:var(--ink); font-size:1.05rem; line-height:1.42; font-weight:600; margin:0 0 .62rem; }
    .feed-preview { color:#a0aaba; font-size:.82rem; line-height:1.6; margin:0; }
    .feed-bottom { margin-top:auto; padding-top:.9rem; }
    .article-link { color:var(--accent-strong)!important; text-decoration:none; font-size:.78rem; font-weight:600; }
    .article-link:hover { text-decoration:underline; }
    .empty-state { color:var(--muted); border:1px dashed var(--line); border-radius:14px; padding:2rem; text-align:center; }
    .update-note { color:#697587; font-size:.67rem; font-family:'DM Mono',monospace; }
    div[data-testid="stTextInput"] input, div[data-testid="stSelectbox"] [data-baseweb="select"] > div {
      min-height:44px; border-radius:10px; background:#11151c; border-color:var(--line);
    }
    div[data-testid="stButton"] > button {
      min-height:42px; border-radius:10px; border:1px solid var(--line);
      background:rgba(27,32,41,.9); color:var(--ink); font-size:.78rem; font-weight:600;
      transition:background .16s ease,border-color .16s ease,transform .16s ease;
    }
    div[data-testid="stButton"] > button:hover { border-color:rgba(182,243,107,.4); color:var(--accent-strong); background:rgba(182,243,107,.07); }
    div[data-testid="stButton"] > button[kind="primary"] { background:var(--accent); color:#10140b; border-color:var(--accent); }
    div[data-testid="stButton"] > button[kind="primary"]:hover { background:var(--accent-strong); color:#10140b; }
    button[role="tab"] { min-height:44px; padding:0 .9rem; }
    [data-testid="stTabs"] [role="tablist"] { gap:.3rem; border-bottom:1px solid var(--line); }
    [data-testid="stTabs"] button[aria-selected="true"] { color:var(--accent-strong); }
    [data-testid="stTabs"] [data-baseweb="tab-highlight"] { background:var(--accent); }
    [data-testid="stAlert"] { border-radius:12px; }
    @media (max-width: 760px) {
      .block-container { padding:.65rem .85rem 2.5rem !important; }
      .hero { display:block; padding-top:1rem; }
      .hero-title { font-size:2.6rem; }
      .live-line { margin-top:.8rem; }
      .featured-card { padding:1rem; }
      .feed-card { min-height:0; padding:1rem; }
      [data-testid="stHorizontalBlock"] { flex-direction:column !important; gap:.45rem !important; }
      [data-testid="column"] { width:100% !important; flex:1 1 100% !important; min-width:100% !important; }
      [data-testid="stTabs"] [role="tablist"] { overflow-x:auto; flex-wrap:nowrap; }
      [data-testid="stTabs"] button[role="tab"] { white-space:nowrap; font-size:.75rem; padding:0 .65rem; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration:.01ms !important; animation-iteration-count:1 !important; transition-duration:.01ms !important; }
    }
    </style>
    """,
    unsafe_allow_html=True,
)


def article_id(story):
    return hashlib.sha256(story["link"].encode("utf-8")).hexdigest()[:20]


def clean_text(value):
    value = html.unescape(str(value or ""))
    value = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", value)
    value = re.sub(r"<[^>]+>", " ", value)
    return " ".join(value.split())


def preview_text(value, limit=160):
    value = clean_text(value)
    if len(value) <= limit:
        return value
    clipped = value[:limit].rsplit(" ", 1)[0].rstrip(" ,;:")
    return f"{clipped}…"


def entry_datetime(entry):
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    if parsed:
        try:
            return datetime.fromtimestamp(calendar.timegm(parsed), tz=timezone.utc)
        except (OverflowError, TypeError, ValueError):
            return None

    date_text = entry.get("published") or entry.get("updated")
    if not date_text:
        return None
    try:
        parsed_date = datetime.fromisoformat(date_text.replace("Z", "+00:00"))
    except ValueError:
        try:
            parsed_date = parsedate_to_datetime(date_text)
        except (TypeError, ValueError, OverflowError):
            return None
    if parsed_date.tzinfo is None:
        parsed_date = parsed_date.replace(tzinfo=timezone.utc)
    return parsed_date.astimezone(timezone.utc)


def safe_article_url(value):
    parsed = urlparse(value)
    return value if parsed.scheme in {"http", "https"} and parsed.netloc else ""


def fetch_feed(source, url):
    response = requests.get(
        url,
        headers={"User-Agent": "TechRadar/2.0 (+RSS news reader)"},
        timeout=(4, 10),
    )
    response.raise_for_status()
    parsed_feed = feedparser.parse(response.content)
    if parsed_feed.bozo and not parsed_feed.entries:
        raise ValueError("The RSS response could not be parsed.")

    stories = []
    for entry in parsed_feed.entries:
        title = clean_text(entry.get("title"))
        link = safe_article_url((entry.get("link") or "").strip())
        if not title or not link:
            continue
        summary = entry.get("summary") or entry.get("description") or ""
        if not summary and entry.get("content"):
            summary = entry["content"][0].get("value", "")
        summary = clean_text(summary)
        if source == "Hacker News" and summary.startswith("Article URL:"):
            summary = "Trending on Hacker News; open the story to explore the community discussion."
        stories.append({
            "title": title,
            "link": link,
            "summary": summary,
            "source": source,
            "published": entry_datetime(entry),
        })
    stories.sort(
        key=lambda story: story["published"] or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )
    return stories[:FEED_STORY_LIMIT]


@st.cache_data(ttl=900, show_spinner=False)
def load_stories():
    stories = []
    errors = []
    active_sources = []
    with ThreadPoolExecutor(max_workers=len(FEEDS)) as executor:
        tasks = {
            executor.submit(fetch_feed, source, url): source
            for source, url in FEEDS.items()
        }
        for task in as_completed(tasks):
            source = tasks[task]
            try:
                stories.extend(task.result())
                active_sources.append(source)
            except (
                requests.RequestException,
                ValueError,
                TypeError,
                KeyError,
                AttributeError,
                UnicodeError,
            ) as error:
                errors.append(f"{source}: {error}")

    unique_stories = {}
    for story in stories:
        unique_stories.setdefault(story["link"], story)
    sorted_stories = sorted(
        unique_stories.values(),
        key=lambda story: story["published"] or datetime.min.replace(tzinfo=timezone.utc),
        reverse=True,
    )
    return sorted_stories, sorted(active_sources), errors, datetime.now(timezone.utc).isoformat()


def get_api_key_from_secrets():
    try:
        return str(st.secrets["GEMINI_API_KEY"]).strip()
    except (KeyError, FileNotFoundError):
        return ""


def load_bookmarks():
    if "bookmarks" in st.session_state:
        return
    bookmarks = {}
    warning = ""
    try:
        if BOOKMARKS_PATH.exists():
            saved = json.loads(BOOKMARKS_PATH.read_text(encoding="utf-8"))
            if isinstance(saved, list):
                for story in saved:
                    if not isinstance(story, dict) or not story.get("link"):
                        continue
                    link = safe_article_url(story["link"])
                    if not link:
                        continue
                    story["link"] = link
                    story["published"] = parse_saved_datetime(story.get("published"))
                    bookmarks[article_id(story)] = story
    except (OSError, json.JSONDecodeError, TypeError, ValueError) as error:
        warning = f"Bookmarks are session-only because the local file could not be read: {error}"
    st.session_state["bookmarks"] = bookmarks
    st.session_state["bookmark_warning"] = warning


def parse_saved_datetime(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except (TypeError, ValueError):
        return None


def persist_bookmarks():
    try:
        records = []
        for story in st.session_state["bookmarks"].values():
            record = dict(story)
            if record.get("published"):
                record["published"] = record["published"].isoformat()
            records.append(record)
        BOOKMARKS_PATH.write_text(
            json.dumps(records, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        st.session_state["bookmark_warning"] = ""
    except (OSError, TypeError, ValueError) as error:
        st.session_state["bookmark_warning"] = (
            f"Bookmark file is unavailable; saves will last for this session only: {error}"
        )


def toggle_bookmark(story):
    bookmarks = st.session_state["bookmarks"]
    key = article_id(story)
    if key in bookmarks:
        del bookmarks[key]
    else:
        bookmarks[key] = dict(story)
    persist_bookmarks()
    st.rerun()


def is_fresh(story, hours=6):
    published = story.get("published")
    if not published:
        return False
    age = datetime.now(timezone.utc) - published
    return timedelta(0) <= age < timedelta(hours=hours)


def format_age(published):
    if not published:
        return "Time unavailable"
    seconds = max(0, int((datetime.now(timezone.utc) - published).total_seconds()))
    if seconds < 60:
        return "Just now"
    if seconds < 3600:
        return f"{seconds // 60}m ago"
    if seconds < 86400:
        return f"{seconds // 3600}h ago"
    if seconds < 7 * 86400:
        return f"{seconds // 86400}d ago"
    return published.astimezone().strftime("%b %d")


def reading_time(story):
    words = len(f"{story['title']} {story['summary']}".split())
    return f"{max(1, math.ceil(words / 220))} min read"


def matches_category(story, category):
    if category in {"All", "Saved ⭐"}:
        return True
    text = story["title"] if category == "Big Launches" else f"{story['title']} {story['summary']}"
    searchable = f" {text} ".lower()
    return any(term in searchable for term in CATEGORY_TERMS[category])


def gemini_generate(api_key, prompt):
    response = requests.post(
        GEMINI_URL,
        headers={"x-goog-api-key": api_key},
        json={"contents": [{"parts": [{"text": prompt}]}]},
        timeout=30,
    )
    response.raise_for_status()
    result = response.json()
    return result["candidates"][0]["content"]["parts"][0]["text"].strip()


def explain_prompt(story):
    return (
        "Explain this news story to a non-technical beginner in exactly two crisp "
        "bullet points. Use these exact labels: 'What is it?' and 'Why does it matter?'. "
        "Be accurate and do not infer facts missing from the supplied story.\n\n"
        f"Headline: {story['title']}\nPreview: {story['summary'][:1600]}"
    )


def brief_prompt(stories):
    headlines = "\n".join(
        f"- [{story['source']}] {story['title']}"
        for story in stories[:15]
    )
    return (
        "Act as a concise technology intelligence editor. From these latest headlines, "
        "write an executive morning briefing with the 5 biggest distinct takeaways in "
        "plain English. Use a numbered list, one or two short sentences per takeaway. "
        "Prioritize significance, group duplicate coverage, and do not invent facts. "
        "If the list does not support five distinct developments, say so instead of padding.\n\n"
        f"Latest headlines:\n{headlines}"
    )


def cached_ai_result(cache_key, api_key, prompt):
    cache = st.session_state.setdefault("ai_cache", {})
    if cache_key not in cache:
        cache[cache_key] = gemini_generate(api_key, prompt)
    return cache[cache_key]


def render_story_card(story, category, api_key):
    key = article_id(story)
    source_color, source_bg = SOURCE_COLORS.get(story["source"], ("#c1c9d6", "#252a33"))
    safe_title = html.escape(story["title"])
    safe_preview = html.escape(preview_text(story["summary"]))
    safe_source = html.escape(story["source"])
    safe_link = html.escape(story["link"], quote=True)
    fresh_badge = '<span class="fresh-badge">NEW · &lt;6h</span>' if is_fresh(story) else ""
    card_html = (
        '<article class="feed-card"><div><div class="feed-meta">'
        f'<span class="source-badge" style="--source-color:{source_color};--source-bg:{source_bg}">{safe_source}</span>'
        f'<span>{html.escape(format_age(story.get("published")))}</span>{fresh_badge}'
        '</div>'
        f'<div class="feed-title">{safe_title}</div>'
        f'<p class="feed-preview">{safe_preview or "Open the original article for the full story."}</p>'
        '</div><div class="feed-bottom">'
        f'<span class="update-note">{html.escape(reading_time(story))}</span>'
        '&nbsp;&nbsp;·&nbsp;&nbsp;'
        f'<a class="article-link" href="{safe_link}" target="_blank" rel="noopener noreferrer">Read original ↗</a>'
        '</div></article>'
    )
    st.markdown(card_html, unsafe_allow_html=True)
    is_saved = key in st.session_state["bookmarks"]
    actions = st.columns(2, gap="small")
    with actions[0]:
        if st.button(
            "★  Saved" if is_saved else "☆  Save",
            key=f"save-{category}-{key}",
            use_container_width=True,
        ):
            toggle_bookmark(story)
    with actions[1]:
        if api_key and st.button(
            "✦  Simple Explain",
            key=f"explain-{category}-{key}",
            use_container_width=True,
        ):
            try:
                result = cached_ai_result(f"explain:{key}", api_key, explain_prompt(story))
                st.session_state[f"show-ai-{category}-{key}"] = result
            except (requests.RequestException, KeyError, IndexError, TypeError, ValueError) as error:
                st.error(f"Gemini could not explain this story: {error}")
    explanation = st.session_state.get(f"show-ai-{category}-{key}")
    if explanation:
        st.info(explanation)


def render_story_grid(stories, category, api_key):
    if not stories:
        st.markdown(
            '<div class="empty-state">No stories in this view. Try another category, source, or search.</div>',
            unsafe_allow_html=True,
        )
        return
    for start in range(0, len(stories), 2):
        row = st.columns(2, gap="medium")
        for column, story in zip(row, stories[start:start + 2]):
            with column:
                render_story_card(story, category, api_key)


load_bookmarks()

with st.sidebar:
    st.markdown("### ◉ &nbsp; Radar settings", unsafe_allow_html=True)
    st.caption("Your independent signal desk for AI and emerging technology.")
    st.markdown("---")
    st.markdown("#### Gemini intelligence")
    st.caption("Add a free Gemini key for story explainers and the daily briefing.")
    secret_key = get_api_key_from_secrets()
    entered_key = st.text_input(
        "Gemini API key",
        type="password",
        placeholder="Paste your key",
        help="Entered keys remain in your Streamlit session. Cloud deployments can use GEMINI_API_KEY secrets.",
    )
    gemini_key = entered_key.strip() or secret_key
    st.caption("Gemini is ready." if gemini_key else "AI features are optional and currently off.")
    st.markdown("---")
    st.markdown("#### Feed coverage")
    st.caption(f"{len(FEEDS)} curated sources · parallel fetch · 15-minute cache")
    if st.session_state.get("bookmark_warning"):
        st.warning(st.session_state["bookmark_warning"])
    else:
        st.caption("Bookmarks are stored locally in bookmarks.json.")


stories, active_sources, feed_errors, fetched_at = load_stories()
bookmarks = st.session_state["bookmarks"]

try:
    last_updated = datetime.fromisoformat(fetched_at).astimezone().strftime("%b %d, %I:%M %p")
except (TypeError, ValueError):
    last_updated = "Waiting for first scan"

brand, updated, brief_button, refresh_button = st.columns([3.2, 2.2, 1.4, 1.25], gap="small")
with brand:
    st.markdown(
        '<div class="topbar"><div class="brand-mark">◉</div><div><div class="brand-name">TECH RADAR</div><div class="brand-sub">Technology intelligence, in focus</div></div></div>',
        unsafe_allow_html=True,
    )
with updated:
    st.markdown(
        f'<div class="topbar"><span class="live-dot"></span><span class="brand-sub">LIVE &nbsp;·&nbsp; UPDATED {html.escape(last_updated.upper())}</span></div>',
        unsafe_allow_html=True,
    )
with brief_button:
    run_brief = st.button(
        "✦  Top 5 Daily Brief",
        disabled=not gemini_key or not stories,
        use_container_width=True,
        help="Use the 15 newest headlines to create an executive briefing.",
    )
with refresh_button:
    if st.button("↻  Refresh Feeds", use_container_width=True, type="primary"):
        load_stories.clear()
        st.rerun()

if run_brief:
    briefing_stories = stories[:15]
    brief_key = "brief:" + hashlib.sha256(
        "|".join(story["link"] for story in briefing_stories).encode("utf-8")
    ).hexdigest()
    try:
        with st.spinner("Reading the latest headlines..."):
            st.session_state["daily_brief"] = cached_ai_result(
                brief_key,
                gemini_key,
                brief_prompt(briefing_stories),
            )
        st.session_state["daily_brief_key"] = brief_key
    except (requests.RequestException, KeyError, IndexError, TypeError, ValueError) as error:
        st.error(f"Gemini could not prepare the briefing: {error}")

st.markdown(
    '<div class="hero"><div><div class="eyebrow">Signal over noise · Issue 01</div><div class="hero-title">TECH RADAR<span>.</span></div><div class="hero-copy">A sharper view of what’s moving in artificial intelligence and the technology shaping tomorrow.</div></div><div class="live-line"><span class="live-dot"></span> SCANNING THE FRONTIER</div></div>',
    unsafe_allow_html=True,
)

if st.session_state.get("daily_brief"):
    with st.container():
        st.markdown("#### ✦ Your Top 5 Daily Brief")
        st.markdown(st.session_state["daily_brief"])

fresh_today = sum(
    1 for story in stories
    if story.get("published")
    and timedelta(0) <= datetime.now(timezone.utc) - story["published"] < timedelta(hours=24)
)
metric_values = [
    ("Total Stories", str(len(stories)), "Across your live feed"),
    ("Fresh Today", str(fresh_today), "Published in the last 24h"),
    ("Saved Bookmarks", str(len(bookmarks)), "Your personal reading list"),
    ("Active Sources", str(len(active_sources)), f"of {len(FEEDS)} connected feeds"),
]
metric_columns = st.columns(4, gap="small")
for column, (label, value, detail) in zip(metric_columns, metric_values):
    with column:
        st.markdown(
            f'<div class="metric-card"><div class="metric-label">{html.escape(label)}</div><div class="metric-value">{html.escape(value)}</div><div class="metric-detail">{html.escape(detail)}</div></div>',
            unsafe_allow_html=True,
        )

major_stories = [story for story in stories if matches_category(story, "Big Launches")]
featured = (major_stories or stories)
if featured:
    featured_story = featured[0]
    feature_label = "FEATURED / BREAKING" if major_stories else "FEATURED STORY"
    st.markdown(
        f"""
        <a href="{html.escape(featured_story['link'], quote=True)}" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:none">
          <div class="featured-card">
            <div class="featured-label">✦ &nbsp;{feature_label}</div>
            <div class="featured-title">{html.escape(featured_story['title'])}</div>
            <div class="featured-meta">{html.escape(featured_story['source'])} &nbsp;·&nbsp; {html.escape(format_age(featured_story.get('published')))} &nbsp;·&nbsp; Read the full story ↗</div>
          </div>
        </a>
        """,
        unsafe_allow_html=True,
    )
else:
    st.markdown(
        '<div class="featured-card"><div class="featured-label">✦ &nbsp;RADAR IS WARMING UP</div><div class="featured-title">Your next signal is on its way.</div><div class="featured-meta">No stories were returned by the connected feeds.</div></div>',
        unsafe_allow_html=True,
    )

if feed_errors:
    with st.expander(f"{len(feed_errors)} feed(s) need attention"):
        for error in sorted(feed_errors):
            st.caption(error)

controls = st.columns([2.4, 1.3, 1.3], gap="small")
with controls[0]:
    search_query = st.text_input(
        "Search the radar",
        placeholder="Search headlines, topics, or sources…",
        label_visibility="collapsed",
        key="story-search",
    ).strip().lower()
with controls[1]:
    source_filter = st.selectbox(
        "Source",
        ["All sources"] + list(FEEDS),
        label_visibility="collapsed",
        key="source-filter",
    )
with controls[2]:
    sort_order = st.selectbox(
        "Sort",
        ["Newest First", "Oldest First"],
        label_visibility="collapsed",
        key="sort-order",
    )

tab_names = ["All", "New AI Tools", "Future Tech", "Big Launches", "Saved ⭐"]
tabs = st.tabs(tab_names)
for category, tab in zip(tab_names, tabs):
    with tab:
        if category == "Saved ⭐":
            selected = list(bookmarks.values())
        else:
            selected = [story for story in stories if matches_category(story, category)]
        if source_filter != "All sources":
            selected = [story for story in selected if story["source"] == source_filter]
        if search_query:
            selected = [
                story for story in selected
                if search_query in story["title"].lower()
                or search_query in story["summary"].lower()
                or search_query in story["source"].lower()
            ]
        selected.sort(
            key=lambda story: story.get("published") or datetime.min.replace(tzinfo=timezone.utc),
            reverse=sort_order == "Newest First",
        )
        st.markdown(
            f'<div class="section-label">{html.escape(category)} &nbsp;·&nbsp; {len(selected)} STORIES</div>',
            unsafe_allow_html=True,
        )
        limit_key = f"visible-stories-{category}"
        visible_limit = st.session_state.setdefault(limit_key, INITIAL_PAGE_SIZE)
        visible_stories = selected[:visible_limit]
        render_story_grid(visible_stories, category, gemini_key)
        if len(visible_stories) < len(selected):
            st.caption(f"Showing {len(visible_stories)} of {len(selected)} stories")
            if st.button(
                f"Load {min(INITIAL_PAGE_SIZE, len(selected) - len(visible_stories))} more",
                key=f"load-more-{category}",
                use_container_width=True,
            ):
                st.session_state[limit_key] = visible_limit + INITIAL_PAGE_SIZE
                st.rerun()
