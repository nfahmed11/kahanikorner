// ── Page config ───────────────────────────────────────────────
// Issues from Oct 2026 on: <script type="application/json" id="issue-config"> is the single
// source of truth (see issue-loader.js). LEGACY: older tkt issues and /qr/book pages still
// define window.STORY_HOME_CONFIG inline, and keep rendering exactly as before.

// Shared practice games, in display order. An issue shows one when games.<id> is present.
const PRACTICE_GAMES = [
  { id: "flashcards", label: "Flashcards", href: "/qr/assets/html/flashcards.html" },
  { id: "quiz", label: "Quiz", href: "/qr/assets/html/quiz.html" },
  { id: "matching", label: "Picture Match", href: "/qr/assets/html/matching.html" },
  { id: "riddles", label: "Riddles", href: "/qr/assets/html/riddles.html" },
  { id: "memory", label: "Memory Game", href: "/qr/assets/html/memory.html" },
  { id: "wordsearch", label: "Word Search", href: "/qr/assets/html/wordsearch.html" },
  { id: "speedgrid", label: "Speed Grid", href: "/qr/assets/html/speedgrid.html" },
  { id: "fallingwords", label: "Falling Words", href: "/qr/assets/html/fallingwords.html" },
];

// Default routes for issue-content games (an issue can override with games.<key>.route)
const GAME_ROUTES = {
  audioNewsletter: "/qr/assets/html/audionewsletter.html",
  fillTheKahani: "/qr/assets/html/fill-the-kahani.html",
  madLib: "/qr/assets/html/urdu-mad-lib.html",
};

function fromIssueConfig(json) {
  const games = {};
  for (const [key, game] of Object.entries(json.games || {})) {
    if (game && game.enabled !== false) games[key] = game;
  }

  return {
    issueId: json.issue.id,
    slug: json.issue.id,
    title: json.issue.title,
    coverImage: json.issue.coverImage,
    orderedWords: json.vocabulary?.words || [],
    activityAnswerKeys: json.activityAnswerKeys || [],
    games,
  };
}

function loadPageConfig() {
  const el = document.getElementById("issue-config");
  if (!el) return window.STORY_HOME_CONFIG || null;

  try {
    const json = window.KKIssue
      ? window.KKIssue.readConfigFromDocument(document)
      : JSON.parse(el.textContent);
    if (!json?.issue?.id) throw new Error('issue-config is missing "issue.id"');
    return fromIssueConfig(json);
  } catch (e) {
    console.error("[KK issue] Could not read issue-config on this page:", e);
    return null;
  }
}

const config = loadPageConfig();

if (!config) {
  const container = document.getElementById("button-container");
  if (container) {
    container.innerHTML = `<p class="ne-section__sub">This issue's activities aren't available right now. Please check back soon!</p>`;
  }
  throw new Error("No issue config found on this page.");
}

function gameHref(key) {
  const route = config.games[key].route || GAME_ROUTES[key];
  return `${route}?issue=${encodeURIComponent(config.issueId)}`;
}

// Static answer keys + a link card for every interactive game that defines games.<key>.card
function getAnswerKeys() {
  const keys = [...(config.activityAnswerKeys || [])];

  for (const [key, game] of Object.entries(config.games || {})) {
    if (!game.card) continue;
    keys.push({
      id: key,
      type: "link",
      title: game.card.title,
      subtitle: game.card.subtitle,
      description: game.card.description,
      linkLabel: game.card.linkLabel,
      href: gameHref(key),
    });
  }

  return keys;
}

const pageTitle = document.getElementById("page-title");
const storyTitleEl = document.getElementById("story-title");
const bookCoverEl = document.getElementById("book-cover");
const buttonContainerEl = document.getElementById("button-container");

const storageKey = `kk-story-level-${config.slug}`;

// ── Story mode ────────────────────────────────────────────────
const LARGE_STORY_THRESHOLD = 30;
const TOTAL_LEVELS = 5;
const CHUNK_LEVELS = 4;

function isLargeStory() {
  return config.orderedWords.length > LARGE_STORY_THRESHOLD;
}

// ── Word selection ────────────────────────────────────────────
// Small/medium stories: cumulative levels, Level 5 = all words
// Large stories: Levels 1–4 = word sets/chunks, Level 5 = all words
const LEVEL_TARGETS = {
  1: 6,
  2: 10,
  3: 15,
  4: 22,
  5: Infinity,
};

const MIN_WORDS = 6;

function getWordsForLevel(words, level) {
  if (level === 5) {
    return words.slice();
  }

  if (isLargeStory()) {
    const chunkSize = Math.ceil(words.length / CHUNK_LEVELS);
    const start = (level - 1) * chunkSize;
    const end = Math.min(start + chunkSize, words.length);
    return words.slice(start, end);
  }

  if (words.length <= MIN_WORDS) {
    return words.slice();
  }

  const target = LEVEL_TARGETS[level] ?? MIN_WORDS;
  return words.slice(0, Math.min(words.length, Math.max(MIN_WORDS, target)));
}

// ── Persistence ───────────────────────────────────────────────
function clampLevel(level, totalLevels) {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(totalLevels, level));
}

function loadSavedLevel() {
  const raw = Number(localStorage.getItem(storageKey));
  if (!raw) return 1;
  return clampLevel(raw, TOTAL_LEVELS);
}

function saveLevel(level) {
  localStorage.setItem(storageKey, String(level));
}

// A book can keep its printed spelling of a word the shared vocabulary spells
// differently: config.aliases maps it ("piyay": "pahiye") and the games
// resolve "piyay=pahiye" (see book-words.js).
function buildWordsParam(words) {
  const aliases = config.aliases || {};
  return encodeURIComponent(
    words.map((w) => (aliases[w] ? `${w}=${aliases[w]}` : w)).join(",")
  );
}

function renderHeader() {
  const title = config.title || "Kahani Korner Story";

  document.title = `Kahani Korner | ${title}`;
  if (pageTitle) pageTitle.textContent = `Kahani Korner | ${title}`;

  // Hide old h1 and book-placeholder (replaced by masthead below)
  if (storyTitleEl) storyTitleEl.style.display = "none";
  if (bookCoverEl) bookCoverEl.style.display = "none";

  // Build masthead section matching the retro preview
  const coverHtml = config.coverImage
    ? `<div class="masthead-cover"><div class="cover-mat"><img src="${config.coverImage}" alt="${title.replace(/"/g, "&quot;")} cover" /></div></div>`
    : "";

  const masthead = document.createElement("div");
  masthead.className = "masthead";
  masthead.innerHTML = `
    <div class="masthead-inner">
      <div class="masthead-text">
        <div class="masthead-brand">The Kahani Times</div>
        <div class="masthead-rule"></div>
        <div class="masthead-title">${title}</div>
      </div>
      ${coverHtml}
    </div>
  `;

  // Insert after <header>, removing any previous masthead first
  const existing = document.querySelector(".masthead");
  if (existing) existing.remove();
  const headerEl = document.querySelector("header");
  if (headerEl) {
    headerEl.insertAdjacentElement("afterend", masthead);
  } else {
    document.body.insertAdjacentElement("afterbegin", masthead);
  }
}

let currentLevel;

// ── Activity helpers ──────────────────────────────────────────
const HELPER_TEXT = {
  readaloud: "Listen to the story",
  allvocabcards: "Practice these words",
  allstory: "Browse everything",
  flashcards: "Flip and learn",
  quiz: "Test what you know",
  matching: "Match words to images",
  riddles: "Guess the word",
  memory: "Find matching pairs",
  wordsearch: "Spot hidden words",
  speedgrid: "Tap fast and win",
  fallingwords: "Catch words in time",
};

// Card illustrations — exact SVGs from the retro preview
const RETRO_CARD_ILLOS = {
  audio: `<svg class="card-illo" viewBox="0 0 80 56" fill="none" aria-hidden="true">
    <rect x="2" y="4" width="76" height="48" rx="7" fill="#ff8a8a" stroke="#3d1a52" stroke-width="2"/>
    <rect x="11" y="10" width="58" height="20" rx="3" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="17" y1="16" x2="63" y2="16" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="17" y1="20" x2="55" y2="20" stroke="#c8b0a0" stroke-width="0.9"/>
    <line x1="17" y1="24" x2="47" y2="24" stroke="#c8b0a0" stroke-width="0.9"/>
    <circle cx="24" cy="40" r="10" fill="#fdf8f0" stroke="#3d1a52" stroke-width="2"/>
    <circle cx="24" cy="40" r="4.5" fill="#ff6b6b" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="24" y1="29" x2="24" y2="33" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="24" y1="47" x2="24" y2="51" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="13" y1="40" x2="17" y2="40" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="31" y1="40" x2="35" y2="40" stroke="#3d1a52" stroke-width="1.2"/>
    <circle cx="56" cy="40" r="10" fill="#fdf8f0" stroke="#3d1a52" stroke-width="2"/>
    <circle cx="56" cy="40" r="4.5" fill="#ff6b6b" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="56" y1="29" x2="56" y2="33" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="56" y1="47" x2="56" y2="51" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="45" y1="40" x2="49" y2="40" stroke="#3d1a52" stroke-width="1.2"/>
    <line x1="63" y1="40" x2="67" y2="40" stroke="#3d1a52" stroke-width="1.2"/>
    <path d="M34 38 Q40 32 46 38" stroke="#3d1a52" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </svg>`,
  keys: `<svg class="card-illo" viewBox="0 0 80 58" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="56" height="50" rx="3" fill="#fdf8f0" stroke="#3d1a52" stroke-width="2"/>
    <rect x="4" y="4" width="56" height="13" rx="3" fill="#9474d9" stroke="#3d1a52" stroke-width="2"/>
    <path d="M46 54 L60 54 L60 40 Z" fill="#c084fc" stroke="#3d1a52" stroke-width="1.5" stroke-linejoin="round"/>
    <line x1="11" y1="24" x2="52" y2="24" stroke="#3d1a52" stroke-width="1.1"/>
    <line x1="11" y1="30" x2="45" y2="30" stroke="#b0a0c0" stroke-width="0.9"/>
    <rect x="11" y="34" width="22" height="16" fill="none" stroke="#3d1a52" stroke-width="1"/>
    <line x1="17" y1="34" x2="17" y2="50" stroke="#3d1a52" stroke-width="0.75"/>
    <line x1="23" y1="34" x2="23" y2="50" stroke="#3d1a52" stroke-width="0.75"/>
    <line x1="29" y1="34" x2="29" y2="50" stroke="#3d1a52" stroke-width="0.75"/>
    <line x1="11" y1="40" x2="33" y2="40" stroke="#3d1a52" stroke-width="0.75"/>
    <line x1="11" y1="46" x2="33" y2="46" stroke="#3d1a52" stroke-width="0.75"/>
    <path d="M38 43 L43 49 L54 36" stroke="#7c5cbf" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </svg>`,
  fill: `<svg class="card-illo" viewBox="0 0 80 56" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="54" height="48" rx="4" fill="#fdf8f0" stroke="#3d1a52" stroke-width="2"/>
    <rect x="4" y="4" width="54" height="11" rx="4" fill="#f472b6" stroke="#3d1a52" stroke-width="2"/>
    <line x1="11" y1="22" x2="51" y2="22" stroke="#3d1a52" stroke-width="1.1"/>
    <line x1="11" y1="30" x2="51" y2="30" stroke="#3d1a52" stroke-width="1.1"/>
    <line x1="11" y1="38" x2="31" y2="38" stroke="#f472b6" stroke-width="2.5" stroke-linecap="round"/>
    <line x1="34" y1="38" x2="51" y2="38" stroke="#3d1a52" stroke-width="1.1"/>
    <line x1="11" y1="46" x2="51" y2="46" stroke="#3d1a52" stroke-width="1.1"/>
    <g transform="rotate(-38 68 44)">
      <rect x="62" y="26" width="8" height="28" rx="1.5" fill="#fbbf24" stroke="#3d1a52" stroke-width="1.5"/>
      <rect x="62" y="26" width="8" height="6" rx="1.5" fill="#e0e0e0" stroke="#3d1a52" stroke-width="1.5"/>
      <polygon points="62,54 70,54 66,60" fill="#f5d9bb" stroke="#3d1a52" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="64.5,58 67.5,58 66,61.5" fill="#3d1a52"/>
    </g>
  </svg>`,
  bank: `<svg class="card-illo" viewBox="0 0 80 56" fill="none" aria-hidden="true">
    <rect x="14" y="8" width="52" height="38" rx="4" fill="#5eead4" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="8" y="4" width="52" height="38" rx="4" fill="#2ec4b6" stroke="#3d1a52" stroke-width="2"/>
    <rect x="12" y="0" width="22" height="8" rx="2" fill="#2ec4b6" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="15" y1="17" x2="51" y2="17" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="15" y1="25" x2="45" y2="25" stroke="#3d1a52" stroke-width="1"/>
    <line x1="15" y1="32" x2="48" y2="32" stroke="#3d1a52" stroke-width="1"/>
    <circle cx="53" cy="38" r="10" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.5"/>
    <text id="card-count-badge" x="53" y="42" text-anchor="middle" font-family="Grandstander,sans-serif" font-size="8" font-weight="700" fill="#3d1a52">?</text>
  </svg>`,
};

// Game tile illustrations — exact SVGs from the retro preview
const RETRO_TILE_ILLOS = {
  flashcards: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="8" y="4" width="32" height="24" rx="3" fill="#9474d9" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="4" y="8" width="32" height="24" rx="3" fill="#c084fc" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="10" y1="16" x2="30" y2="16" stroke="#fdf8f0" stroke-width="1.2"/>
    <line x1="10" y1="21" x2="24" y2="21" stroke="#fdf8f0" stroke-width="1"/>
    <line x1="10" y1="26" x2="27" y2="26" stroke="#fdf8f0" stroke-width="1"/>
  </svg>`,
  quiz: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <path d="M6 4 h32 a3 3 0 0 1 3 3 v16 a3 3 0 0 1 -3 3 H20 l-6 7 v-7 H6 a3 3 0 0 1 -3 -3 V7 a3 3 0 0 1 3 -3 Z" fill="#fbbf24" stroke="#3d1a52" stroke-width="1.5"/>
    <path d="M14 15 L20 21 L31 10" stroke="#3d1a52" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  matching: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="22" height="20" rx="2" fill="#5eead4" stroke="#3d1a52" stroke-width="1.5"/>
    <path d="M8 20 L14 10 L20 20 Z" fill="#2ec4b6" stroke="#3d1a52" stroke-width="1"/>
    <circle cx="17" cy="12" r="2.5" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1"/>
    <rect x="28" y="8" width="14" height="12" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="30" y1="12" x2="40" y2="12" stroke="#2ec4b6" stroke-width="1.2"/>
    <line x1="30" y1="16" x2="37" y2="16" stroke="#c0e8e4" stroke-width="1"/>
    <line x1="26" y1="14" x2="28" y2="14" stroke="#3d1a52" stroke-width="1.5" stroke-linecap="round"/>
    <polyline points="26,11 29,14 26,17" stroke="#3d1a52" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  riddles: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <circle cx="22" cy="14" r="10" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.5"/>
    <circle cx="22" cy="14" r="7" fill="#fce7f3" stroke="none"/>
    <path d="M18 11 a4 4 0 0 1 8 0 c0 3 -4 3 -4 6" stroke="#be185d" stroke-width="2" stroke-linecap="round" fill="none"/>
    <circle cx="22" cy="20" r="1.2" fill="#be185d"/>
    <rect x="17" y="24" width="10" height="3" rx="1" fill="#f9a8d4" stroke="#3d1a52" stroke-width="1"/>
    <rect x="18.5" y="27" width="7" height="3" rx="1" fill="#f472b6" stroke="#3d1a52" stroke-width="1"/>
  </svg>`,
  memory: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="16" height="13" rx="2" fill="#7dd3fc" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="24" y="4" width="16" height="13" rx="2" fill="#7dd3fc" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="4" y="20" width="16" height="13" rx="2" fill="#38bdf8" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="24" y="20" width="16" height="13" rx="2" fill="#38bdf8" stroke="#3d1a52" stroke-width="1.5"/>
    <text x="12" y="14" text-anchor="middle" font-size="9" fill="#3d1a52">★</text>
    <text x="32" y="14" text-anchor="middle" font-size="9" fill="#3d1a52">★</text>
    <text x="12" y="30" text-anchor="middle" font-size="9" fill="#3d1a52" font-weight="700" font-family="Grandstander,sans-serif">?</text>
    <text x="32" y="30" text-anchor="middle" font-size="9" fill="#3d1a52" font-weight="700" font-family="Grandstander,sans-serif">?</text>
  </svg>`,
  wordsearch: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="4" y="4" width="28" height="28" rx="2" fill="#a7f3d0" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="11" y1="4" x2="11" y2="32" stroke="#3d1a52" stroke-width="0.6"/>
    <line x1="18" y1="4" x2="18" y2="32" stroke="#3d1a52" stroke-width="0.6"/>
    <line x1="25" y1="4" x2="25" y2="32" stroke="#3d1a52" stroke-width="0.6"/>
    <line x1="4" y1="11" x2="32" y2="11" stroke="#3d1a52" stroke-width="0.6"/>
    <line x1="4" y1="18" x2="32" y2="18" stroke="#3d1a52" stroke-width="0.6"/>
    <line x1="4" y1="25" x2="32" y2="25" stroke="#3d1a52" stroke-width="0.6"/>
    <ellipse cx="18" cy="18" rx="12" ry="7" fill="none" stroke="#059669" stroke-width="2" transform="rotate(-30 18 18)"/>
    <circle cx="37" cy="10" r="5" fill="none" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="41" y1="14" x2="44" y2="17" stroke="#3d1a52" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,
  speedgrid: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="4" y="12" width="11" height="10" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.2"/>
    <rect x="17" y="12" width="11" height="10" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.2"/>
    <rect x="30" y="12" width="11" height="10" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.2"/>
    <rect x="4" y="24" width="11" height="10" rx="2" fill="#f9a8d4" stroke="#3d1a52" stroke-width="1.2"/>
    <rect x="17" y="24" width="11" height="10" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.2"/>
    <rect x="30" y="24" width="11" height="10" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.2"/>
    <path d="M20 2 L14 14 L20 14 L16 22 L26 8 L20 8 Z" fill="#fbbf24" stroke="#3d1a52" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`,
  fallingwords: `<svg class="tile-illo" viewBox="0 0 44 36" fill="none" aria-hidden="true">
    <rect x="4" y="2" width="13" height="10" rx="2" fill="#fed7aa" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="16" y="10" width="13" height="10" rx="2" fill="#fdba74" stroke="#3d1a52" stroke-width="1.5"/>
    <rect x="28" y="4" width="13" height="10" rx="2" fill="#fb923c" stroke="#3d1a52" stroke-width="1.5"/>
    <line x1="10.5" y1="12" x2="10.5" y2="17" stroke="#3d1a52" stroke-width="1.5" stroke-linecap="round"/>
    <polyline points="8,15 10.5,18 13,15" stroke="#3d1a52" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="22.5" y1="20" x2="22.5" y2="25" stroke="#3d1a52" stroke-width="1.5" stroke-linecap="round"/>
    <polyline points="20,23 22.5,26 25,23" stroke="#3d1a52" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="4" y="28" width="37" height="5" rx="2" fill="#fdf8f0" stroke="#3d1a52" stroke-width="1.5"/>
  </svg>`,
};

const ACTIVITY_ICONS = {
  readaloud: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
  flashcards: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/><path d="m8 13 4-7 4 7"/><path d="M9.1 11h5.7"/></svg>`,
  quiz: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V7"/><path d="m16 12 2 2 4-4"/><path d="M22 6V4a1 1 0 0 0-1-1h-5a4 4 0 0 0-4 4 4 4 0 0 0-4-4H3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h6a3 3 0 0 1 3 3 3 3 0 0 1 3-3h6a1 1 0 0 0 1-1v-1.3"/></svg>`,
  matching: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>`,
  riddles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  memory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 18V5"/><path d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4"/><path d="M17.598 6.5A3 3 0 1 0 12 5a3 3 0 1 0-5.598 1.5"/><path d="M17.997 5.125a4 4 0 0 1 2.526 5.77"/><path d="M18 18a4 4 0 0 0 2-7.464"/><path d="M19.967 17.483A4 4 0 1 1 12 18a4 4 0 1 1-7.967-.517"/><path d="M6 18a4 4 0 0 1-2-7.464"/><path d="M6.003 5.125a4 4 0 0 0-2.526 5.77"/></svg>`,
  wordsearch: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  speedgrid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 16a3 3 0 0 1 2.24 5"/><path d="M18 12h.01"/><path d="M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3"/><path d="M20 8.54V4a2 2 0 1 0-4 0v3"/><path d="M7.612 12.524a3 3 0 1 0-1.6 4.3"/></svg>`,
  allvocabcards: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/></svg>`,
  allstory: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`,
  fallingwords: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"/><path d="m6 16 6 6 6-6"/><rect x="2" y="4" width="6" height="4" rx="1"/><rect x="9" y="2" width="6" height="4" rx="1"/><rect x="16" y="5" width="6" height="4" rx="1"/></svg>`,
  wordsort: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/><path d="m17 3 3 3-3 3"/><path d="m7 21-3-3 3-3"/></svg>`,
};

function getStoryAudioHref() {
  if (config.games) {
    return config.games.audioNewsletter ? gameHref("audioNewsletter") : null;
  }
  return config.activities?.find((a) => a.id === "readaloud")?.href ?? null;
}

// ── Newspaper Extras section ───────────────────────────────────
function renderNewspaperExtrasSection() {
  const totalWords = config.orderedWords.length;

  const section = document.createElement("div");
  section.className = "ne-section";

  // Section header
  const sectionHeader = document.createElement("div");
  sectionHeader.className = "ne-section__header";
  sectionHeader.innerHTML = `
    <h2 class="section-title">Inside This Issue</h2>
    <div class="section-rule"></div>
    <p class="section-sub">Everything that goes with this month's printed newspaper.</p>
  `;
  section.appendChild(sectionHeader);

  // Main 2×2 card grid: Story Audio, Answer Keys, Fill the Kahani, Full Word Bank
  const audioHref = getStoryAudioHref();
  const hasAnswerKeys = getAnswerKeys().length > 0;
  const mainGrid = document.createElement("div");
  mainGrid.className = "ne-main-grid";

  if (audioHref) {
    const audioCard = document.createElement("a");
    audioCard.href = audioHref;
    audioCard.className = "ne-card ne-card--audio";
    audioCard.innerHTML = `
      ${RETRO_CARD_ILLOS.audio}
      <div class="card-text">
        <div class="card-title">Story Audio</div>
        <div class="card-sub">Listen to this month's story</div>
      </div>
    `;
    mainGrid.appendChild(audioCard);
  }

  if (hasAnswerKeys) {
    const akCard = document.createElement("button");
    akCard.type = "button";
    akCard.className = "ne-card ne-card--keys";
    akCard.innerHTML = `
      ${RETRO_CARD_ILLOS.keys}
      <div class="card-text">
        <div class="card-title">Newspaper Extras</div>
        <div class="card-sub">Activity answer keys and this month's extras</div>
      </div>
    `;
    akCard.addEventListener("click", openActivityAnswerKeysModal);
    mainGrid.appendChild(akCard);
  }

  // Fill the Kahani card
  const ftkQuestions = config.games
    ? config.games.fillTheKahani?.game?.questions
    : config.fillTheKahani?.questions;
  const hasFtk = Array.isArray(ftkQuestions) && ftkQuestions.length > 0;

  const fillKahaniCard = document.createElement(hasFtk ? "a" : "div");
  fillKahaniCard.className = "ne-card ne-card--fillkahani" + (hasFtk ? "" : " ne-card--fillkahani-soon");
  fillKahaniCard.setAttribute("aria-label", "Fill the Kahani — Fill in missing words from this month's kahani");
  fillKahaniCard.innerHTML = `
    ${RETRO_CARD_ILLOS.fill}
    <div class="card-text">
      <div class="card-title">Fill the Kahani</div>
      <div class="card-sub">${hasFtk ? "Fill in missing words from this month's kahani" : "Coming soon"}</div>
    </div>
  `;

  if (hasFtk && config.games) {
    // The game loads this issue's content itself from ?issue=
    fillKahaniCard.href = gameHref("fillTheKahani");
  } else if (hasFtk) {
    // LEGACY: hand the inline config to the game through sessionStorage
    const FTK_HREF = "/qr/assets/html/fill-the-kahani.html";
    fillKahaniCard.href = FTK_HREF;
    fillKahaniCard.addEventListener("click", function (event) {
      event.preventDefault();
      try {
        sessionStorage.setItem("KAHANI_CURRENT_ISSUE", JSON.stringify(config));
      } catch (e) {
        console.warn("[KK] Could not save issue config to sessionStorage", e);
      }
      window.location.href = FTK_HREF;
    });
  }

  mainGrid.appendChild(fillKahaniCard);

  // Full Word Bank card — reflects the currently selected level
  const bankCard = document.createElement("a");
  bankCard.id = "ne-bank-card";
  bankCard.className = "ne-card ne-card--bank";
  bankCard.innerHTML = `
    ${RETRO_CARD_ILLOS.bank}
    <div class="card-text">
      <div class="card-title" id="ne-bank-title"></div>
      <div class="card-sub" id="ne-bank-sub"></div>
    </div>
  `;
  mainGrid.appendChild(bankCard);
  section.appendChild(mainGrid);

  // Word Sets module — compact chooser below the 4-card grid
  const wordSetsCard = document.createElement("div");
  wordSetsCard.className = "ne-wordsets";
  wordSetsCard.innerHTML = `
    <div class="ne-wordsets__header">
      <div class="ne-wordsets__icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/>
          <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/>
          <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>
        </svg>
      </div>
      <div class="ne-wordsets__info">
        <div class="ne-wordsets__title">Choose a Word Set</div>
        <div class="ne-wordsets__sub">Practice a few story words at a time.</div>
      </div>
    </div>
    <div class="ne-pills-row" id="ne-pills-row"></div>
    <p class="ne-level-summary" id="ne-level-summary"></p>
  `;
  section.appendChild(wordSetsCard);

  // Build the level pills
  const pillsRow = wordSetsCard.querySelector("#ne-pills-row");
  for (let level = 1; level <= TOTAL_LEVELS; level++) {
    const words = getWordsForLevel(config.orderedWords, level);
    const label = level === 5 ? "All" : `${level}`;
    const ariaLabel =
      level === 5 ? `All ${totalWords} words` : `Set ${level} — ${words.length} words`;

    const pill = document.createElement("button");
    pill.className = `ne-pill${level === currentLevel ? " ne-pill--active" : ""}`;
    pill.type = "button";
    pill.textContent = label;
    pill.setAttribute("data-level", level);
    pill.setAttribute("aria-label", ariaLabel);

    pill.addEventListener("click", () => {
      currentLevel = level;
      saveLevel(level);
      wordSetsCard.querySelectorAll(".ne-pill").forEach((p) => {
        p.classList.toggle("ne-pill--active", Number(p.getAttribute("data-level")) === level);
      });
      updateNeSummary(level, totalWords);
      renderPracticeGamesSection();
      updateBankCard(level);
    });

    pillsRow.appendChild(pill);
  }

  updateNeSummary(currentLevel, totalWords);

  buttonContainerEl.appendChild(section);
  updateBankCard(currentLevel);
}

function updateNeSummary(level, totalWords) {
  const summaryEl = document.getElementById("ne-level-summary");
  if (!summaryEl) return;

  if (level === 5) {
    summaryEl.textContent = `Showing all ${totalWords} words`;
    return;
  }

  if (isLargeStory()) {
    const chunkSize = Math.ceil(totalWords / CHUNK_LEVELS);
    const start = (level - 1) * chunkSize;
    const end = Math.min(start + chunkSize, totalWords);
    summaryEl.textContent = `Set ${level} of ${CHUNK_LEVELS} · Words ${start + 1}–${end} of ${totalWords}`;
  } else {
    const count = getWordsForLevel(config.orderedWords, level).length;
    summaryEl.textContent = `${count} of ${totalWords} words`;
  }
}

function updateBankCard(level) {
  const card = document.getElementById("ne-bank-card");
  if (!card) return;

  const totalWords = config.orderedWords.length;
  const words = getWordsForLevel(config.orderedWords, level);
  card.href = `/qr/assets/html/allvocab.html?words=${buildWordsParam(words)}`;

  const titleEl = document.getElementById("ne-bank-title");
  const subEl = document.getElementById("ne-bank-sub");

  if (level === 5) {
    if (titleEl) titleEl.textContent = "Full Word Bank";
    if (subEl) subEl.textContent = `Browse all ${totalWords} words from this story`;
  } else {
    if (titleEl) titleEl.textContent = `Word Set ${level}`;
    if (subEl) subEl.textContent = `Browse ${words.length} of ${totalWords} words`;
  }
}

// ── Practice Games section ─────────────────────────────────────
function buildPracticeGameButtons() {
  const activeWords = getWordsForLevel(config.orderedWords, currentLevel ?? loadSavedLevel());
  const wordsParam = buildWordsParam(activeWords);
  const buttons = [];

  if (config.games) {
    for (const game of PRACTICE_GAMES) {
      if (!config.games[game.id]) continue;
      buttons.push({
        id: game.id,
        label: config.games[game.id].label || game.label,
        href: `${game.href}?words=${wordsParam}`,
      });
    }
    return buttons;
  }

  // LEGACY: inline `activities` list (quiz/fill-in-the-blank and speed grid/falling words
  // were added implicitly after flashcards and word search)
  for (const activity of config.activities) {
    if (activity.id === "readaloud") continue;

    const sep = activity.href.includes("?") ? "&" : "?";
    const href = activity.useWordsParam
      ? `${activity.href}${sep}words=${wordsParam}`
      : activity.href;

    buttons.push({ id: activity.id, label: activity.label, href });

    if (activity.id === "flashcards") {
      buttons.push({
        id: "quiz",
        label: "Quiz",
        href: `/qr/assets/html/quiz.html?words=${wordsParam}`,
      });
    }

    if (activity.id === "wordsearch") {
      buttons.push({
        id: "speedgrid",
        label: "Speed Grid",
        href: `/qr/assets/html/speedgrid.html?words=${wordsParam}`,
      });
      buttons.push({
        id: "fallingwords",
        label: "Falling Words",
        href: `/qr/assets/html/fallingwords.html?words=${wordsParam}`,
      });
    }
  }

  return buttons;
}

function renderPracticeGamesSection() {
  const existing = document.getElementById("pg-section");
  if (existing) existing.remove();

  const buttons = buildPracticeGameButtons();
  if (buttons.length === 0) return;

  const section = document.createElement("div");
  section.id = "pg-section";
  section.className = "pg-section";

  const sectionHeader = document.createElement("div");
  sectionHeader.className = "pg-section__header";
  sectionHeader.innerHTML = `
    <div class="section-label-row"><span class="section-badge section-badge--games">Practice</span></div>
    <h2 class="section-title section-title--teal">Practice Games</h2>
    <div class="section-rule" style="background:linear-gradient(90deg,var(--teal),transparent)"></div>
    <p class="section-sub">Play with this month's Urdu words</p>
  `;
  section.appendChild(sectionHeader);

  const grid = document.createElement("div");
  grid.className = "activity-section__grid";

  for (const btn of buttons) {
    const link = document.createElement("a");
    link.className = `button button--${btn.id}`;
    link.href = btn.href;

    const illo = RETRO_TILE_ILLOS[btn.id] || ACTIVITY_ICONS[btn.id] || "";
    const helper = HELPER_TEXT[btn.id] || "";

    link.innerHTML = `
      ${illo}
      <div class="tile-name">${btn.label}</div>
      ${helper ? `<div class="tile-hint">${helper}</div>` : ""}
    `;

    grid.appendChild(link);
  }

  section.appendChild(grid);
  buttonContainerEl.appendChild(section);
}

// ── Activity Answer Keys modal ────────────────────────────────
function openActivityAnswerKeysModal() {
  const existing = document.getElementById("ak-full-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "ak-full-overlay";
  overlay.className = "ak-full-overlay";

  const panel = document.createElement("div");
  panel.className = "ak-full-panel";

  function closePanel() {
    overlay.classList.remove("open");
    setTimeout(() => overlay.remove(), 300);
  }

  const header = document.createElement("div");
  header.className = "ak-full-header";

  const headerText = document.createElement("div");
  const titleEl = document.createElement("h2");
  titleEl.className = "ak-full-title";
  titleEl.textContent = "Activity Answer Keys";
  const subtitleEl = document.createElement("p");
  subtitleEl.className = "ak-full-subtitle";
  subtitleEl.textContent = "Check answers for this month's newspaper activities.";
  headerText.appendChild(titleEl);
  headerText.appendChild(subtitleEl);

  const closeBtn = document.createElement("button");
  closeBtn.className = "ak-full-close";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.innerHTML = "✕";
  closeBtn.addEventListener("click", closePanel);

  header.appendChild(headerText);
  header.appendChild(closeBtn);
  panel.appendChild(header);

  const content = document.createElement("div");
  content.className = "ak-full-content";

  const cards = getAnswerKeys().map((ak) => {
    const card = renderAnswerKeyCard(ak);
    content.appendChild(card);
    return card;
  });

  // Accordion: clicking a trigger opens it and closes all others
  cards.forEach((card) => {
    const trigger = card.querySelector(".ak-accordion__trigger");
    const body = card.querySelector(".ak-accordion__body");

    trigger.addEventListener("click", () => {
      const isOpen = card.classList.contains("ak-accordion--open");

      cards.forEach((c) => {
        c.classList.remove("ak-accordion--open");
        const b = c.querySelector(".ak-accordion__body");
        if (b) b.style.maxHeight = "0";
      });

      if (!isOpen) {
        card.classList.add("ak-accordion--open");
        body.style.maxHeight = body.scrollHeight + "px";
      }
    });
  });

  panel.appendChild(content);
  overlay.appendChild(panel);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closePanel();
  });

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("open"));
}

function renderAnswerKeyCard(ak) {
  const card = document.createElement("div");
  card.className = "ak-key-card ak-accordion";

  // Clickable header row (acts as the accordion trigger)
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "ak-accordion__trigger";

  const triggerText = document.createElement("div");
  triggerText.className = "ak-accordion__label";

  const titleEl = document.createElement("div");
  titleEl.className = "ak-key-title";
  titleEl.textContent = ak.title;
  triggerText.appendChild(titleEl);

  if (ak.subtitle) {
    const subEl = document.createElement("div");
    subEl.className = "ak-key-subtitle";
    subEl.textContent = ak.subtitle;
    triggerText.appendChild(subEl);
  }

  const chevron = document.createElement("span");
  chevron.className = "ak-accordion__chevron";
  chevron.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><polyline points="6 9 12 15 18 9"/></svg>`;

  trigger.appendChild(triggerText);
  trigger.appendChild(chevron);
  card.appendChild(trigger);

  // Collapsible body (starts closed)
  const body = document.createElement("div");
  body.className = "ak-accordion__body";
  body.style.maxHeight = "0";

  if ((ak.type === "text" || ak.type === "mixed") && ak.answers?.length) {
    const list = document.createElement("ol");
    list.className = "ak-answers-list";

    ak.answers.forEach((answer, i) => {
      const item = document.createElement("li");
      item.className = "ak-answer-item";

      const numEl = document.createElement("div");
      numEl.className = "ak-answer-num";
      numEl.textContent = i + 1;
      item.appendChild(numEl);

      const answerBody = document.createElement("div");
      answerBody.className = "ak-answer-body";

      const promptEl = document.createElement("div");
      promptEl.className = "ak-answer-prompt";
      promptEl.textContent = answer.prompt;
      answerBody.appendChild(promptEl);

      if (answer.romanUrdu) {
        const romanEl = document.createElement("div");
        romanEl.className = "ak-answer-roman";
        romanEl.textContent = answer.romanUrdu;
        answerBody.appendChild(romanEl);
      }

      if (answer.urdu) {
        const urduEl = document.createElement("div");
        urduEl.className = "ak-answer-urdu";
        urduEl.setAttribute("dir", "rtl");
        urduEl.textContent = answer.urdu;
        answerBody.appendChild(urduEl);
      }

      item.appendChild(answerBody);
      list.appendChild(item);
    });

    body.appendChild(list);
  }

  if ((ak.type === "image" || ak.type === "mixed") && ak.image) {
    const imgWrapper = document.createElement("div");
    imgWrapper.className = "ak-image-wrapper";

    const img = document.createElement("img");
    img.src = ak.image;
    img.alt = ak.imageAlt || `${ak.title} answer key`;
    img.className = "ak-image";
    imgWrapper.appendChild(img);

    const openBtn = document.createElement("a");
    openBtn.className = "ak-download-btn";
    openBtn.href = ak.image;
    openBtn.target = "_blank";
    openBtn.rel = "noopener noreferrer";
    openBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
        <polyline points="7 10 12 15 17 10"/>
        <line x1="12" y1="15" x2="12" y2="3"/>
      </svg>
      Open full image
    `;
    imgWrapper.appendChild(openBtn);

    body.appendChild(imgWrapper);
  }

  if (ak.type === "bingo" && Array.isArray(ak.squares)) {
    const list = document.createElement("ol");
    list.className = "ak-answers-list ak-bingo-list";

    ak.squares.forEach((sq) => {
      const item = document.createElement("li");
      item.className = "ak-answer-item" + (sq.freeSpace ? " ak-answer-item--free" : "");

      const numEl = document.createElement("div");
      numEl.className = "ak-answer-num";
      numEl.textContent = sq.number;
      item.appendChild(numEl);

      const answerBody = document.createElement("div");
      answerBody.className = "ak-answer-body";

      const promptEl = document.createElement("div");
      promptEl.className = "ak-answer-prompt";
      promptEl.textContent = sq.prompt;
      answerBody.appendChild(promptEl);

      const questionRU = sq.questionRomanUrdu || sq.phraseRomanUrdu || sq.starterRomanUrdu;
      const questionU  = sq.questionUrdu     || sq.phraseUrdu     || sq.starterUrdu;

      if (questionRU) {
        const romanEl = document.createElement("div");
        romanEl.className = "ak-answer-roman";
        romanEl.textContent = questionRU;
        answerBody.appendChild(romanEl);
      }
      if (questionU) {
        const urduEl = document.createElement("div");
        urduEl.className = "ak-answer-urdu";
        urduEl.setAttribute("dir", "rtl");
        urduEl.textContent = questionU;
        answerBody.appendChild(urduEl);
      }

      // Sentence starter (shown separately when a question was shown first)
      if ((sq.questionRomanUrdu || sq.phraseRomanUrdu) && sq.starterRomanUrdu) {
        const starterRomanEl = document.createElement("div");
        starterRomanEl.className = "ak-answer-roman ak-answer-starter";
        starterRomanEl.textContent = sq.starterRomanUrdu;
        answerBody.appendChild(starterRomanEl);

        if (sq.starterUrdu) {
          const starterUrduEl = document.createElement("div");
          starterUrduEl.className = "ak-answer-urdu ak-answer-starter";
          starterUrduEl.setAttribute("dir", "rtl");
          starterUrduEl.textContent = sq.starterUrdu;
          answerBody.appendChild(starterUrduEl);
        }
      }

      if (Array.isArray(sq.examples) && sq.examples.length) {
        const exList = document.createElement("ul");
        exList.className = "ak-bingo-examples";
        sq.examples.forEach((ex) => {
          const exItem = document.createElement("li");
          exItem.textContent = ex;
          exList.appendChild(exItem);
        });
        answerBody.appendChild(exList);
      }

      item.appendChild(answerBody);
      list.appendChild(item);
    });

    body.appendChild(list);
  }

  // Interactive version of a newspaper activity (e.g. the Urdu Mad Lib)
  if (ak.type === "link" && ak.href) {
    const linkWrapper = document.createElement("div");
    linkWrapper.className = "ak-link-wrapper";

    if (ak.description) {
      const descEl = document.createElement("p");
      descEl.className = "ak-link-text";
      descEl.textContent = ak.description;
      linkWrapper.appendChild(descEl);
    }

    const playBtn = document.createElement("a");
    playBtn.className = "ak-download-btn";
    playBtn.href = ak.href;
    playBtn.textContent = `${ak.linkLabel || "Play online"} →`;
    linkWrapper.appendChild(playBtn);

    body.appendChild(linkWrapper);
  }

  card.appendChild(body);
  return card;
}

function init() {
  renderHeader();
  currentLevel = loadSavedLevel();
  buttonContainerEl.innerHTML = "";
  renderNewspaperExtrasSection();
  renderPracticeGamesSection();
}

init();
