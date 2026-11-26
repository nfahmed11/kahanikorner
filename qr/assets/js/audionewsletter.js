// Shared audio newsletter template — all issues via ?issue=<slug> or legacy data.

// ── Helpers ───────────────────────────────────────────────────────────
function formatTime(secs) {
  if (!secs || !isFinite(secs)) return "";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function padNum(n) {
  return String(n).padStart(2, "0");
}

function deriveCoverFromAudioBase(audioBase) {
  return (audioBase || "").replace(/\/assets\/audio\/?$/, "/assets/images/bookcover.webp");
}

// ── Descriptions ──────────────────────────────────────────────────────
// Generic sub-labels that shouldn't be shown as descriptions
const GENERIC_SUBS = new Set([
  "this month's story", "word of the day", "word of the day — pardes",
  "main story", "helpful advice from dada", "get some advice from dada",
]);

const FALLBACKS = {
  askdada: "Hear Dada's take on this month's question about life.",
  word:    "Take a closer look at this month's Urdu word and what it means.",
};

function getRecordingDesc(section) {
  const sub = (section.sub || "").trim();
  if (sub && !GENERIC_SUBS.has(sub.toLowerCase())) return sub;

  const audio = (section.audio || "").toLowerCase();
  const title = (section.title || "").toLowerCase();

  if (audio.includes("askdada") || title.includes("dada se")) return FALLBACKS.askdada;
  if (audio.includes("word") || title.includes("lafz"))         return FALLBACKS.word;

  return null;
}

// Label shown above each feature type
const LABEL_BY_TAGCLASS = {
  vocab:  "Word of the Day",
  advice: "Ask Dada",
  letter: "Letter from Dada Jee",
};

function featureLabel(page) {
  return LABEL_BY_TAGCLASS[page.tagClass] || page.tag || "";
}

// Button label — capped to avoid overlong buttons
function playLabel(title) {
  const full = `Play ${title}`;
  return full.length <= 24 ? full : "Play audio";
}

// Reuse the hero SVG icons inside more-row buttons
const BTN_PLAY_SVG  = `<svg class="btn-icon-play"  viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const BTN_PAUSE_SVG = `<svg class="btn-icon-pause" viewBox="0 0 24 24" fill="currentColor" width="20" height="20" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;

// ── State ─────────────────────────────────────────────────────────────
let audioEl     = null;
let isPlaying   = false;
let currentSrc  = null; // absolute URL of the loaded track
let storyRelSrc = null; // relative path for the main story (to pass to audioEl.src)
let storyAbsSrc = null; // absolute URL of the main story (for comparison)

// ── Render ────────────────────────────────────────────────────────────
function renderIssue(issue) {
  document.getElementById("docTitle").textContent = `${issue.title} — Audio Newsletter`;
  document.getElementById("storyTitle").textContent = issue.title;
  document.getElementById("issueLine").textContent =
    `${issue.monthYear} · Vol. ${padNum(issue.vol)} · No. ${padNum(issue.no)}`;

  // Teaser text
  document.getElementById("storyTeaser").textContent =
    issue.teaser || "Listen to this month's story and follow along in your newspaper.";

  // Cover
  const coverUrl = issue.coverImage || deriveCoverFromAudioBase(issue.audioBase);
  const coverImg = document.getElementById("bookCover");
  if (coverUrl) {
    coverImg.src = coverUrl;
    coverImg.alt = issue.title;
    coverImg.onerror = () => document.getElementById("heroRight").classList.add("no-cover");
  } else {
    document.getElementById("heroRight").classList.add("no-cover");
  }

  // Story audio (first page, first section)
  const storySrc = (() => {
    const a = issue.pages[0]?.sections?.[0]?.audio;
    return a ? (issue.audioBase + a).replace(/\/+/g, "/") : null;
  })();

  if (!storySrc) {
    document.getElementById("playStoryBtn").disabled = true;
  } else {
    storyRelSrc = storySrc;
    storyAbsSrc = new URL(storySrc, window.location.href).href;
    prefetchDuration(storySrc, (dur) => {
      document.getElementById("storyDuration").textContent = dur;
    });
  }

  // "More to listen to" — pages after the first
  const extraPages = issue.pages.slice(1);
  if (extraPages.length > 0) {
    renderMoreSection(extraPages, issue.audioBase);
  }
}

function prefetchDuration(src, callback) {
  const tmp = new Audio();
  tmp.preload = "metadata";
  tmp.src = src;
  tmp.addEventListener("loadedmetadata", () => {
    if (isFinite(tmp.duration)) callback(formatTime(tmp.duration));
    tmp.src = "";
  }, { once: true });
}

function renderMoreSection(extraPages, audioBase) {
  const moreSection = document.getElementById("moreSection");
  const moreList    = document.getElementById("moreList");

  const rows = extraPages.flatMap((page, pageIdx) =>
    page.sections.map((section, secIdx) => {
      const src    = (audioBase + section.audio).replace(/\/+/g, "/");
      const esc    = (s) => s.replace(/"/g, "&quot;");
      const label  = featureLabel(page);
      const desc   = section.description || getRecordingDesc(section);
      const btnLbl = playLabel(section.title);
      const isFirst = pageIdx === 0 && secIdx === 0;

      return `<div class="more-row${isFirst ? "" : " more-row--ruled"}"
          data-audio="${esc(src)}"
          data-title="${esc(section.title)}">
        ${label ? `<p class="more-label">${label}</p>` : ""}
        <p class="more-title">${section.title}</p>
        ${desc ? `<p class="more-desc">${desc}</p>` : ""}
        <div class="more-play-row">
          <button class="play-story-btn more-play-btn" type="button"
            data-audio="${esc(src)}"
            data-title="${esc(section.title)}"
            aria-label="${esc(btnLbl)}">
            ${BTN_PLAY_SVG}${BTN_PAUSE_SVG}
            <span class="btn-label">${btnLbl}</span>
          </button>
          <span class="more-dur" data-src="${esc(src)}"></span>
        </div>
      </div>`;
    })
  ).join("");

  moreList.innerHTML = rows;
  moreSection.classList.remove("hidden");

  // Fetch durations asynchronously
  moreList.querySelectorAll(".more-dur[data-src]").forEach((el) => {
    prefetchDuration(el.dataset.src, (dur) => { el.textContent = dur; });
  });
}

// ── Play state ────────────────────────────────────────────────────────
function showPlayer() {
  const bar = document.getElementById("playerBar");
  bar.classList.remove("hidden");
  bar.removeAttribute("aria-hidden");
}

function updateAllButtons() {
  const storyBtn  = document.getElementById("playStoryBtn");
  const playerBtn = document.getElementById("playerPlay");

  const storyActive = storyAbsSrc && currentSrc === storyAbsSrc;

  // Hero button icon + label
  storyBtn.classList.toggle("is-playing", storyActive && isPlaying);
  const label = storyBtn.querySelector(".btn-label");
  if (label) {
    if (storyActive && isPlaying)      label.textContent = "Pause story";
    else if (storyActive && !isPlaying && currentSrc === storyAbsSrc) label.textContent = "Resume story";
    else                               label.textContent = "Play story";
  }

  // Sticky player button
  playerBtn.classList.toggle("is-playing", isPlaying);

  // More-row buttons
  document.querySelectorAll(".more-play-btn").forEach((btn) => {
    const abs    = new URL(btn.dataset.audio, window.location.href).href;
    const isCurr = abs === currentSrc;
    const active = isCurr && isPlaying;
    btn.classList.toggle("is-playing", active);
    const lbl = btn.querySelector(".btn-label");
    if (lbl) {
      const base = playLabel(btn.dataset.title);
      if (active)              lbl.textContent = base.replace(/^Play/, "Pause");
      else if (isCurr)         lbl.textContent = base.replace(/^Play/, "Resume");
      else                     lbl.textContent = base;
    }
    btn.setAttribute("aria-label", btn.querySelector(".btn-label")?.textContent || btn.dataset.title);
  });
}

// ── Interactions ──────────────────────────────────────────────────────
function initInteractions() {
  audioEl = document.getElementById("audioEl");

  const heroBtn     = document.getElementById("playStoryBtn");
  const playerPlay  = document.getElementById("playerPlay");
  const playerSkip  = document.getElementById("playerSkip");
  const playerSeek  = document.getElementById("playerSeek");
  const playerTitle = document.getElementById("playerTitle");
  const playerTotal = document.getElementById("playerTotal");

  function playSrc(src, title) {
    const absUrl = new URL(src, window.location.href).href;
    if (audioEl.src !== absUrl) {
      audioEl.src = src;
      currentSrc  = absUrl;
      playerTitle.textContent = title;
      playerTotal.textContent = "";
      playerSeek.value = 0;
      playerSeek.style.setProperty("--pct", "0%");
      document.getElementById("playerElapsed").textContent = "0:00";
    }
    audioEl.play().catch(() => {});
    showPlayer();
  }

  // Hero play button
  heroBtn.addEventListener("click", () => {
    if (!storyRelSrc || heroBtn.disabled) return;
    if (currentSrc === storyAbsSrc) {
      isPlaying ? audioEl.pause() : audioEl.play().catch(() => {});
    } else {
      playSrc(storyRelSrc, document.getElementById("storyTitle").textContent);
    }
  });

  // More-row buttons (delegated)
  document.getElementById("moreList")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".more-play-btn");
    if (!btn) return;
    const src   = btn.dataset.audio;
    const title = btn.dataset.title;
    const abs   = new URL(src, window.location.href).href;
    if (currentSrc === abs) {
      isPlaying ? audioEl.pause() : audioEl.play().catch(() => {});
    } else {
      playSrc(src, title);
    }
  });

  // Sticky player play/pause
  playerPlay.addEventListener("click", () => {
    isPlaying ? audioEl.pause() : audioEl.play().catch(() => {});
  });

  // Skip back 15s
  playerSkip.addEventListener("click", () => {
    audioEl.currentTime = Math.max(0, (audioEl.currentTime || 0) - 15);
  });

  // Audio events
  audioEl.addEventListener("play", () => {
    isPlaying = true;
    updateAllButtons();
    showPlayer();
  });

  audioEl.addEventListener("pause", () => {
    isPlaying = false;
    updateAllButtons();
  });

  audioEl.addEventListener("ended", () => {
    isPlaying = false;
    updateAllButtons();
  });

  audioEl.addEventListener("timeupdate", () => {
    if (!audioEl.duration) return;
    const pct = (audioEl.currentTime / audioEl.duration) * 100;
    playerSeek.value = pct;
    playerSeek.style.setProperty("--pct", pct + "%");
    document.getElementById("playerElapsed").textContent = formatTime(audioEl.currentTime);
  });

  audioEl.addEventListener("loadedmetadata", () => {
    const dur = formatTime(audioEl.duration);
    playerTotal.textContent = dur;
    // Also update hero duration if this is the story
    if (storyAbsSrc && audioEl.src === storyAbsSrc) {
      document.getElementById("storyDuration").textContent = dur;
    }
  });

  // Seek bar
  playerSeek.addEventListener("input", () => {
    playerSeek.style.setProperty("--pct", playerSeek.value + "%");
    if (audioEl.duration) {
      audioEl.currentTime = (playerSeek.value / 100) * audioEl.duration;
    }
  });
}

// ── Data loading ──────────────────────────────────────────────────────
function loadFromIssueConfig() {
  return window.KKIssue.loadGame("audioNewsletter").then(({ issue, config, game, baseUrl }) => {
    const audioBase = new URL(game.audioBase || "./assets/audio/", baseUrl).pathname;
    const coverImage = issue.coverImage
      ? new URL(issue.coverImage, baseUrl).pathname
      : null;
    return {
      title:      game.title || issue.title,
      monthYear:  issue.monthYear,
      vol:        issue.vol,
      no:         issue.no,
      teaser:     issue.teaser || null,
      audioBase,
      coverImage,
      pages:      game.pages || [],
    };
  });
}

function showUnavailable() {
  document.getElementById("storyTitle").textContent = "Coming Soon!";
  document.getElementById("issueLine").textContent = "";
  document.getElementById("storyTeaser").textContent = "This issue's audio hasn't been added yet. Check back soon!";
  document.getElementById("playStoryBtn").disabled = true;
}

// ── Boot ──────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  if (!document.getElementById("moreSection")) return;

  const slug         = new URLSearchParams(window.location.search).get("issue");
  const legacyIssues = window.AUDIONEWSLETTER_ISSUES || {};
  const legacyIssue  = slug
    ? legacyIssues[slug]
    : legacyIssues[Object.keys(legacyIssues).pop()];

  const loading = legacyIssue
    ? Promise.resolve({
        ...legacyIssue,
        coverImage: legacyIssue.coverImage || deriveCoverFromAudioBase(legacyIssue.audioBase),
        teaser:     legacyIssue.teaser || null,
      })
    : loadFromIssueConfig();

  loading.then(
    (issue) => {
      if (!issue.pages || !issue.pages.length) {
        showUnavailable();
        return;
      }
      renderIssue(issue);
      initInteractions();
    },
    (error) => {
      window.KKIssue.logFailure("Audio newsletter", error);
      showUnavailable();
    }
  );
});
