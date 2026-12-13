import { renderMarkdown } from "./markdown.js";

const USERNAME = "Mosberg";
const EXCLUDED_REPO = `${USERNAME.toLowerCase()}.github.io`;
const LIVE_CACHE_KEY = "mosberg_github_live_cache_v1";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const CATEGORY_META = {
  all: {
    label: "All Repositories",
    cover: "assets/images/covers/cover-devtools.png",
  },
  modding: {
    label: "Game Modding",
    cover: "assets/images/covers/cover-modding.png",
  },
  ai: { label: "AI & Local LLMs", cover: "assets/images/covers/cover-ai.png" },
  devtools: {
    label: "Dev Tools",
    cover: "assets/images/covers/cover-devtools.png",
  },
  creative: {
    label: "Creative & Sprites",
    cover: "assets/images/covers/cover-creative.png",
  },
};

const LANG_COLORS = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  "C#": "#178600",
  "C++": "#f34b7d",
  Java: "#b07219",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Vue: "#41b883",
  Shell: "#89e051",
  PowerShell: "#012456",
  Lua: "#000080",
  GLSL: "#5686a5",
  C: "#555555",
};

const state = {
  profile: null,
  repos: [],
  languageTotals: {},
  category: "all",
  language: "all",
  sort: "pushed",
  search: "",
  includeForks: true,
  view: "grid",
  syncedAt: null,
  sourceMode: "static",
};

const els = {
  syncBtn: document.getElementById("syncBtn"),
  syncLabel: document.getElementById("syncLabel"),
  themeToggle: document.getElementById("themeToggle"),
  searchShortcutBtn: document.getElementById("searchShortcutBtn"),
  profileLocation: document.getElementById("profileLocation"),
  profileBio: document.getElementById("profileBio"),
  statRepos: document.getElementById("statRepos"),
  statStars: document.getElementById("statStars"),
  statLanguages: document.getElementById("statLanguages"),
  statLastPush: document.getElementById("statLastPush"),
  heroLangBar: document.getElementById("heroLangBar"),
  spotlightGrid: document.getElementById("spotlightGrid"),
  categoryTabs: document.getElementById("categoryTabs"),
  searchInput: document.getElementById("searchInput"),
  languageFilter: document.getElementById("languageFilter"),
  sortSelect: document.getElementById("sortSelect"),
  includeForks: document.getElementById("includeForks"),
  resultsMeta: document.getElementById("resultsMeta"),
  repoGrid: document.getElementById("repoGrid"),
  emptyState: document.getElementById("emptyState"),
  resetFiltersBtn: document.getElementById("resetFiltersBtn"),
  stackBar: document.getElementById("stackBar"),
  stackChips: document.getElementById("stackChips"),
  forceRefreshBtn: document.getElementById("forceRefreshBtn"),
  modal: document.getElementById("repoModal"),
  modalClose: document.getElementById("modalClose"),
  modalCategory: document.getElementById("modalCategory"),
  modalTitle: document.getElementById("modalTitle"),
  modalCover: document.getElementById("modalCover"),
  modalDesc: document.getElementById("modalDesc"),
  modalMeta: document.getElementById("modalMeta"),
  modalTopics: document.getElementById("modalTopics"),
  modalCloneCmd: document.getElementById("modalCloneCmd"),
  copyCloneBtn: document.getElementById("copyCloneBtn"),
  modalActions: document.getElementById("modalActions"),
  modalReadme: document.getElementById("modalReadme"),
  readmeStatus: document.getElementById("readmeStatus"),
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getLangColor(lang) {
  return LANG_COLORS[lang] || "#94a3b8";
}

function timeAgo(iso) {
  if (!iso) return "—";
  const diffSec = Math.max(
    1,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000),
  );
  const units = [
    ["y", 31536000],
    ["mo", 2592000],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
  ];
  for (const [label, secs] of units) {
    const val = Math.floor(diffSec / secs);
    if (val >= 1) return `${val}${label} ago`;
  }
  return "just now";
}

function inferCategory(repo) {
  const haystack = [
    repo.name,
    repo.description || "",
    ...(repo.topics || []),
    repo.language || "",
  ]
    .join(" ")
    .toLowerCase();

  if (
    /(unturned|minecraft|minescape|kanto|modding|modder|forge|fabric|u3-sdk|blockbench)/.test(
      haystack,
    )
  ) {
    return "modding";
  }
  if (
    /(comfyui|lm-studio|local-llm|stable-diffusion|sdxl|lora|generative-ai|\bai\b|llm|heroloom)/.test(
      haystack,
    )
  ) {
    return "ai";
  }
  if (
    /(sprite|pixel|aseprite|pokesprite|lpc|manga|comic|asset)/.test(haystack)
  ) {
    return "creative";
  }
  return "devtools";
}

function getDescription(repo) {
  if (repo.description && repo.description.trim())
    return repo.description.trim();
  if (repo.readmeSummary && repo.readmeSummary.trim())
    return repo.readmeSummary.trim();
  const langNote = repo.language
    ? `${repo.language} project`
    : "Open-source repository";
  return `${langNote} by ${USERNAME} on GitHub.`;
}

function normalizeLiveRepo(raw, existing) {
  const category = existing?.category || inferCategory(raw);
  const liveUrl =
    raw.homepage ||
    (raw.has_pages
      ? `https://${USERNAME.toLowerCase()}.github.io/${raw.name}/`
      : "") ||
    existing?.homepage ||
    "";

  return {
    id: raw.id,
    name: raw.name,
    fullName: raw.full_name,
    description: raw.description || existing?.description || "",
    readmeSummary: existing?.readmeSummary || "",
    category,
    htmlUrl: raw.html_url,
    homepage: liveUrl,
    language: raw.language || existing?.language || null,
    languages:
      existing?.languages || (raw.language ? { [raw.language]: 1 } : {}),
    topics:
      Array.isArray(raw.topics) && raw.topics.length
        ? raw.topics
        : existing?.topics || [],
    stars: raw.stargazers_count ?? 0,
    forks: raw.forks_count ?? 0,
    watchers: raw.watchers_count ?? 0,
    openIssues: raw.open_issues_count ?? 0,
    sizeKb: raw.size ?? 0,
    isFork: Boolean(raw.fork),
    isArchived: Boolean(raw.archived),
    hasPages: Boolean(raw.has_pages),
    license:
      raw.license?.spdx_id || raw.license?.name || existing?.license || null,
    defaultBranch: raw.default_branch || existing?.defaultBranch || "main",
    latestRelease: existing?.latestRelease || null,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    pushedAt: raw.pushed_at,
  };
}

function computeLanguageTotals(repos) {
  const totals = {};
  for (const r of repos) {
    if (r.languages && Object.keys(r.languages).length > 0) {
      for (const [lang, bytes] of Object.entries(r.languages)) {
        totals[lang] = (totals[lang] || 0) + bytes;
      }
    } else if (r.language) {
      totals[r.language] = (totals[r.language] || 0) + 1000;
    }
  }
  return totals;
}

function setSyncStatus(text, syncing = false) {
  els.syncLabel.textContent = text;
  els.syncBtn.classList.toggle("syncing", syncing);
}

async function loadStaticData() {
  try {
    const [reposRes, profileRes] = await Promise.all([
      fetch("data/repos.json", { cache: "no-cache" }),
      fetch("data/profile.json", { cache: "no-cache" }),
    ]);

    if (profileRes.ok) {
      state.profile = await profileRes.json();
    }
    if (reposRes.ok) {
      const payload = await reposRes.json();
      state.repos = (payload.repos || []).filter(
        (r) => r.name.toLowerCase() !== EXCLUDED_REPO,
      );
      state.languageTotals =
        payload.languageTotals || computeLanguageTotals(state.repos);
      state.syncedAt = payload.syncedAt;
      state.sourceMode = "static";
      return true;
    }
  } catch {
    // Static files unavailable; live API loader will populate
  }
  return false;
}

async function hydrateLiveFromGitHub(force = false) {
  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem(LIVE_CACHE_KEY) || "null");
      if (
        cached &&
        Date.now() - cached.fetchedAt < CACHE_TTL_MS &&
        Array.isArray(cached.repos)
      ) {
        applyLiveRepos(cached.repos, cached.profile, cached.fetchedAt);
        return;
      }
    } catch {
      // ignore storage errors
    }
  }

  setSyncStatus("Syncing GitHub…", true);
  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${USERNAME}`),
      fetch(
        `https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner&sort=pushed`,
      ),
    ]);

    if (!reposRes.ok) {
      throw new Error(`GitHub API ${reposRes.status}`);
    }

    const liveRepos = await reposRes.json();
    const liveProfile = userRes.ok ? await userRes.json() : null;
    const now = Date.now();

    try {
      localStorage.setItem(
        LIVE_CACHE_KEY,
        JSON.stringify({
          fetchedAt: now,
          repos: liveRepos,
          profile: liveProfile,
        }),
      );
    } catch {
      // ignore quota errors
    }

    applyLiveRepos(liveRepos, liveProfile, now);
  } catch (err) {
    console.warn("Live GitHub hydration skipped:", err.message);
    if (state.syncedAt) {
      setSyncStatus(`Synced ${timeAgo(state.syncedAt)}`, false);
    } else {
      setSyncStatus("Offline snapshot", false);
    }
  }
}

function applyLiveRepos(rawRepos, rawProfile, timestampMs) {
  const existingMap = new Map(
    state.repos.map((r) => [r.name.toLowerCase(), r]),
  );
  const merged = rawRepos
    .filter((r) => !r.private && r.name.toLowerCase() !== EXCLUDED_REPO)
    .map((r) => normalizeLiveRepo(r, existingMap.get(r.name.toLowerCase())));

  merged.sort((a, b) => new Date(b.pushedAt) - new Date(a.pushedAt));
  state.repos = merged;
  state.languageTotals = computeLanguageTotals(merged);
  state.syncedAt = new Date(timestampMs).toISOString();
  state.sourceMode = "live";

  if (rawProfile) {
    state.profile = {
      ...(state.profile || {}),
      login: rawProfile.login,
      name: rawProfile.name || rawProfile.login,
      bio: rawProfile.bio || state.profile?.bio || "",
      location: rawProfile.location || state.profile?.location || "Denmark",
      avatarUrl: rawProfile.avatar_url,
    };
  }

  setSyncStatus(`Live · ${timeAgo(state.syncedAt)}`, false);
  renderAll();
}

function renderProfileAndStats() {
  if (state.profile?.location) {
    els.profileLocation.textContent = state.profile.location;
  }
  if (state.profile?.bio) {
    els.profileBio.textContent = state.profile.bio;
  }

  const totalStars = state.repos.reduce((s, r) => s + (r.stars || 0), 0);
  const langs = Object.keys(state.languageTotals);
  const latest = state.repos[0]?.pushedAt;

  els.statRepos.textContent = String(state.repos.length);
  els.statStars.textContent = String(totalStars);
  els.statLanguages.textContent = String(langs.length);
  els.statLastPush.textContent = latest ? timeAgo(latest) : "—";

  // Top 4 languages preview in hero card
  const sortedLangs = Object.entries(state.languageTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const sum = sortedLangs.reduce((s, [, v]) => s + v, 0) || 1;

  els.heroLangBar.innerHTML = `
    <div class="lang-bar" style="height:7px;">
      ${sortedLangs
        .map(
          ([lang, bytes]) =>
            `<span title="${esc(lang)}" style="width:${((bytes / sum) * 100).toFixed(1)}%;background:${getLangColor(lang)}"></span>`,
        )
        .join("")}
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:0.65rem;font-size:0.76rem;color:var(--text-muted);">
      ${sortedLangs
        .map(
          ([lang, bytes]) =>
            `<span class="lang-pill"><span class="lang-dot" style="background:${getLangColor(lang)}"></span>${esc(lang)} ${((bytes / sum) * 100).toFixed(0)}%</span>`,
        )
        .join("")}
    </div>
  `;
}

function renderSpotlight() {
  // Score repos to pick top 3 spotlight items automatically
  const scored = [...state.repos]
    .filter((r) => !r.isFork && !r.isArchived)
    .map((r) => {
      let score =
        (r.stars || 0) * 10 + (r.homepage ? 8 : 0) + (r.topics?.length ? 4 : 0);
      if (r.description) score += 3;
      const daysOld = (Date.now() - new Date(r.pushedAt).getTime()) / 86400000;
      score += Math.max(0, 10 - daysOld * 0.25);
      return { repo: r, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.repo);

  els.spotlightGrid.innerHTML = scored
    .map((r) => createRepoCardHtml(r, true))
    .join("");
}

function renderLanguageDropdown() {
  const langs = [
    ...new Set(state.repos.map((r) => r.language).filter(Boolean)),
  ].sort();
  const current = state.language;
  els.languageFilter.innerHTML =
    `<option value="all">All Languages</option>` +
    langs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
  els.languageFilter.value = langs.includes(current) ? current : "all";
}

function updateCategoryCounts() {
  const counts = { all: 0, modding: 0, ai: 0, devtools: 0, creative: 0 };
  for (const r of state.repos) {
    if (!state.includeForks && r.isFork) continue;
    counts.all++;
    if (counts[r.category] !== undefined) counts[r.category]++;
  }
  for (const [k, v] of Object.entries(counts)) {
    const el = document.getElementById(`count-${k}`);
    if (el) el.textContent = String(v);
  }
}

function getFilteredRepos() {
  const q = state.search.trim().toLowerCase();
  const list = state.repos.filter((r) => {
    if (!state.includeForks && r.isFork) return false;
    if (state.category !== "all" && r.category !== state.category) return false;
    if (state.language !== "all" && r.language !== state.language) return false;
    if (q) {
      const hay = [
        r.name,
        r.description,
        r.readmeSummary,
        r.language || "",
        ...(r.topics || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (state.sort === "stars")
      return b.stars - a.stars || new Date(b.pushedAt) - new Date(a.pushedAt);
    if (state.sort === "name") return a.name.localeCompare(b.name);
    if (state.sort === "size") return (b.sizeKb || 0) - (a.sizeKb || 0);
    return new Date(b.pushedAt) - new Date(a.pushedAt);
  });

  return list;
}

function createLangBarHtml(repo) {
  const entries = Object.entries(repo.languages || {});
  if (!entries.length) {
    if (!repo.language) return "";
    return `<div class="lang-bar"><span style="width:100%;background:${getLangColor(repo.language)}"></span></div>`;
  }
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;
  return `<div class="lang-bar">${entries
    .slice(0, 5)
    .map(
      ([lang, bytes]) =>
        `<span title="${esc(lang)} (${((bytes / total) * 100).toFixed(1)}%)" style="width:${((bytes / total) * 100).toFixed(1)}%;background:${getLangColor(lang)}"></span>`,
    )
    .join("")}</div>`;
}

function createRepoCardHtml(repo, isSpotlight = false) {
  const cat = CATEGORY_META[repo.category] || CATEGORY_META.devtools;
  const desc = getDescription(repo);
  const topics = (repo.topics || []).slice(0, 4);

  return `
    <article class="repo-card" data-repo="${esc(repo.name)}">
      <div class="repo-cover">
        <img src="${esc(cat.cover)}" alt="" loading="lazy" />
        <div class="repo-cover-overlay">
          <span class="badge ${isSpotlight ? "badge-amber" : "badge-cyan"}">${esc(cat.label)}</span>
          <div style="display:flex;gap:0.35rem;">
            ${repo.homepage ? '<span class="badge badge-amber">Live App</span>' : ""}
            ${repo.isFork ? '<span class="badge">Fork</span>' : ""}
          </div>
        </div>
      </div>

      <div class="repo-body">
        <div class="repo-title-row">
          <h3 class="repo-name">
            <button type="button" class="inspect-trigger" data-repo="${esc(repo.name)}">${esc(repo.name)}</button>
          </h3>
          <div class="repo-stats">
            <span title="Stars">★ ${repo.stars}</span>
            <span title="Forks">⑂ ${repo.forks}</span>
          </div>
        </div>

        <p class="repo-desc">${esc(desc)}</p>

        ${
          topics.length
            ? `<div class="repo-topics">${topics
                .map((t) => `<span class="topic-chip">#${esc(t)}</span>`)
                .join("")}</div>`
            : ""
        }

        ${createLangBarHtml(repo)}

        <div class="repo-footer">
          <span class="lang-pill">
            <span class="lang-dot" style="background:${getLangColor(repo.language)}"></span>
            ${esc(repo.language || "Markdown / Docs")} · ${esc(timeAgo(repo.pushedAt))}
          </span>
          <div class="repo-actions">
            <button type="button" class="link-btn inspect-trigger" data-repo="${esc(repo.name)}">Inspect</button>
            ${
              repo.homepage
                ? `<a class="link-btn live" href="${esc(repo.homepage)}" target="_blank" rel="noopener noreferrer">Live ↗</a>`
                : ""
            }
            <a class="link-btn" href="${esc(repo.htmlUrl)}" target="_blank" rel="noopener noreferrer">Repo ↗</a>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderRepoGrid() {
  updateCategoryCounts();
  const filtered = getFilteredRepos();
  els.resultsMeta.textContent = `Showing ${filtered.length} of ${state.repos.length} repositories`;
  els.repoGrid.classList.toggle("list-view", state.view === "list");

  if (!filtered.length) {
    els.repoGrid.innerHTML = "";
    els.emptyState.classList.remove("hidden");
    return;
  }

  els.emptyState.classList.add("hidden");
  els.repoGrid.innerHTML = filtered
    .map((r) => createRepoCardHtml(r, false))
    .join("");
}

function renderStackSection() {
  const entries = Object.entries(state.languageTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;

  els.stackBar.innerHTML = entries
    .map(
      ([lang, bytes]) =>
        `<span title="${esc(lang)}: ${((bytes / total) * 100).toFixed(1)}%" style="width:${((bytes / total) * 100).toFixed(2)}%;background:${getLangColor(lang)}"></span>`,
    )
    .join("");

  els.stackChips.innerHTML = entries
    .map(([lang, bytes]) => {
      const pct = ((bytes / total) * 100).toFixed(1);
      return `
        <button type="button" class="stack-chip" data-lang="${esc(lang)}">
          <span class="lang-dot" style="background:${getLangColor(lang)}"></span>
          <span>${esc(lang)}</span>
          <span class="stack-pct">${pct}%</span>
        </button>
      `;
    })
    .join("");
}

function renderAll() {
  renderProfileAndStats();
  renderSpotlight();
  renderLanguageDropdown();
  renderRepoGrid();
  renderStackSection();
}

async function openRepoModal(repoName) {
  const repo = state.repos.find((r) => r.name === repoName);
  if (!repo) return;

  const cat = CATEGORY_META[repo.category] || CATEGORY_META.devtools;
  els.modalCategory.textContent = cat.label;
  els.modalTitle.textContent = repo.name;
  els.modalCover.src = cat.cover;
  els.modalDesc.textContent = getDescription(repo);
  els.modalCloneCmd.textContent = `git clone ${repo.htmlUrl}.git`;
  els.copyCloneBtn.textContent = "Copy";

  const metaItems = [
    repo.language ? `Language: ${repo.language}` : null,
    `★ ${repo.stars} stars`,
    `⑂ ${repo.forks} forks`,
    repo.license ? `License: ${repo.license}` : null,
    repo.latestRelease ? `Release: ${repo.latestRelease.tag}` : null,
    `Updated ${timeAgo(repo.pushedAt)}`,
  ].filter(Boolean);

  els.modalMeta.innerHTML = metaItems
    .map((m) => `<span class="badge">${esc(m)}</span>`)
    .join("");
  els.modalTopics.innerHTML = (repo.topics || [])
    .map((t) => `<span class="topic-chip">#${esc(t)}</span>`)
    .join("");

  els.modalActions.innerHTML = `
    <a class="btn btn-primary btn-sm" href="${esc(repo.htmlUrl)}" target="_blank" rel="noopener noreferrer">Open on GitHub ↗</a>
    ${
      repo.homepage
        ? `<a class="btn btn-secondary btn-sm" href="${esc(repo.homepage)}" target="_blank" rel="noopener noreferrer">Open Live App ↗</a>`
        : ""
    }
  `;

  els.readmeStatus.textContent = "Fetching README.md…";
  els.modalReadme.innerHTML = "<p>Loading README from GitHub…</p>";
  els.modal.showModal();

  try {
    const branch = repo.defaultBranch || "main";
    let res = await fetch(
      `https://raw.githubusercontent.com/${repo.fullName}/${branch}/README.md`,
    );
    if (!res.ok) {
      res = await fetch(
        `https://api.github.com/repos/${repo.fullName}/readme`,
        {
          headers: { Accept: "application/vnd.github.raw+json" },
        },
      );
    }
    if (!res.ok) throw new Error("No README found");
    const md = await res.text();
    els.readmeStatus.textContent = "Loaded live";
    els.modalReadme.innerHTML = renderMarkdown(md, repo);
  } catch {
    els.readmeStatus.textContent = "Unavailable";
    els.modalReadme.innerHTML = `<p>No README preview available. <a href="${esc(repo.htmlUrl)}" target="_blank" rel="noopener noreferrer">View repository on GitHub ↗</a></p>`;
  }
}

function initTheme() {
  const saved = localStorage.getItem("mosberg_theme");
  const prefersLight = window.matchMedia?.(
    "(prefers-color-scheme: light)",
  ).matches;
  const theme = saved || (prefersLight ? "light" : "dark");
  document.documentElement.setAttribute("data-theme", theme);

  els.themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme");
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("mosberg_theme", next);
  });
}

function bindEvents() {
  els.categoryTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    state.category = btn.dataset.category;
    els.categoryTabs.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b === btn;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", String(active));
    });
    renderRepoGrid();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderRepoGrid();
  });

  els.languageFilter.addEventListener("change", (e) => {
    state.language = e.target.value;
    renderRepoGrid();
  });

  els.sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderRepoGrid();
  });

  els.includeForks.addEventListener("change", (e) => {
    state.includeForks = e.target.checked;
    renderRepoGrid();
  });

  document.querySelectorAll(".view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.view = btn.dataset.view;
      document
        .querySelectorAll(".view-btn")
        .forEach((b) => b.classList.toggle("active", b === btn));
      renderRepoGrid();
    });
  });

  els.resetFiltersBtn.addEventListener("click", () => {
    state.category = "all";
    state.language = "all";
    state.search = "";
    state.includeForks = true;
    els.searchInput.value = "";
    els.languageFilter.value = "all";
    els.includeForks.checked = true;
    els.categoryTabs.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.category === "all");
    });
    renderRepoGrid();
  });

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(".inspect-trigger");
    if (trigger) {
      openRepoModal(trigger.dataset.repo);
      return;
    }
    const langChip = e.target.closest(".stack-chip");
    if (langChip) {
      state.language = langChip.dataset.lang;
      els.languageFilter.value = state.language;
      renderRepoGrid();
      document
        .getElementById("repositories")
        ?.scrollIntoView({ behavior: "smooth" });
    }
  });

  els.modalClose.addEventListener("click", () => els.modal.close());
  els.modal.addEventListener("click", (e) => {
    if (e.target === els.modal) els.modal.close();
  });

  els.copyCloneBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.modalCloneCmd.textContent);
      els.copyCloneBtn.textContent = "Copied!";
      setTimeout(() => {
        els.copyCloneBtn.textContent = "Copy";
      }, 1500);
    } catch {
      els.copyCloneBtn.textContent = "Failed";
    }
  });

  els.syncBtn.addEventListener("click", () => hydrateLiveFromGitHub(true));
  els.forceRefreshBtn.addEventListener("click", () =>
    hydrateLiveFromGitHub(true),
  );

  const focusSearch = () => {
    els.searchInput.focus();
    els.searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  els.searchShortcutBtn.addEventListener("click", focusSearch);

  document.addEventListener("keydown", (e) => {
    if (
      (e.key === "/" && document.activeElement.tagName !== "INPUT") ||
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
    ) {
      e.preventDefault();
      focusSearch();
    }
  });
}

async function boot() {
  initTheme();
  bindEvents();

  const hasStatic = await loadStaticData();
  if (hasStatic) {
    setSyncStatus(`Synced ${timeAgo(state.syncedAt)}`, false);
    renderAll();
  }

  // Always hydrate live updates in the background (respecting 10-min cache)
  await hydrateLiveFromGitHub(!hasStatic);
}

boot();
