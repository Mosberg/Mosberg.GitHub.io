#!/usr/bin/env node
/**
 * Self-updating repository sync script for Mosberg.GitHub.io.
 * Fetches profile + all public repositories (excluding Mosberg.GitHub.io),
 * enriches with language breakdown, latest release, and README summary,
 * and writes data/profile.json, data/repos.json, and feed.xml.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "data");

const USERNAME = process.env.GITHUB_USERNAME || "Mosberg";
const EXCLUDED_REPOS = new Set([`${USERNAME.toLowerCase()}.github.io`]);
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";

const HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "Mosberg-GitHub-IO-Sync/1.0",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
};

async function ghFetch(url, { raw = false } = {}) {
  const res = await fetch(url, {
    headers: raw
      ? { ...HEADERS, Accept: "application/vnd.github.raw+json" }
      : HEADERS,
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `GitHub API ${res.status} for ${url}: ${text.slice(0, 200)}`,
    );
  }
  return raw ? res.text() : res.json();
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

function extractReadmeSummary(markdown) {
  if (!markdown) return "";
  const lines = markdown.split(/\r?\n/);
  const para = [];
  let inCode = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (!line) {
      if (para.length > 0) break;
      continue;
    }
    // Skip headings, badges, HTML tags, blockquotes, horizontal rules
    if (
      line.startsWith("#") ||
      line.startsWith("![") ||
      line.startsWith("[![") ||
      line.startsWith("<") ||
      line.startsWith("---") ||
      line.startsWith("===")
    ) {
      if (para.length > 0) break;
      continue;
    }
    para.push(line);
    if (para.join(" ").length >= 180) break;
  }

  const cleaned = para
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  return cleaned.length > 180 ? `${cleaned.slice(0, 177).trim()}...` : cleaned;
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current], current);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker()),
  );
  return results;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildRssFeed(profile, repos) {
  const items = repos.slice(0, 20).map((r) => {
    const title = `${r.name}${r.language ? ` (${r.language})` : ""}`;
    const desc =
      r.description || r.readmeSummary || `GitHub repository by ${USERNAME}`;
    const pubDate = new Date(r.pushedAt || r.updatedAt).toUTCString();
    return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(r.htmlUrl)}</link>
      <guid isPermaLink="true">${escapeXml(r.htmlUrl)}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml(desc)}</description>
    </item>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(profile.name || USERNAME)} — GitHub Repositories</title>
    <link>https://${USERNAME.toLowerCase()}.github.io/</link>
    <atom:link href="https://${USERNAME.toLowerCase()}.github.io/feed.xml" rel="self" type="application/rss+xml"/>
    <description>Automatically updated feed of ${escapeXml(USERNAME)}'s open-source repositories.</description>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items.join("\n")}
  </channel>
</rss>
`;
}

async function main() {
  console.log(`Syncing GitHub data for ${USERNAME}...`);

  const user = await ghFetch(`https://api.github.com/users/${USERNAME}`);
  const allRepos = [];
  let page = 1;
  while (true) {
    const batch = await ghFetch(
      `https://api.github.com/users/${USERNAME}/repos?per_page=100&page=${page}&type=owner&sort=pushed`,
    );
    if (!Array.isArray(batch) || batch.length === 0) break;
    allRepos.push(...batch);
    if (batch.length < 100) break;
    page++;
  }

  const filtered = allRepos.filter(
    (r) => !EXCLUDED_REPOS.has(r.name.toLowerCase()) && !r.private,
  );

  const enriched = await mapWithConcurrency(filtered, 4, async (repo) => {
    const [languages, release, readmeRaw] = await Promise.all([
      ghFetch(repo.languages_url).catch(() => null),
      ghFetch(
        `https://api.github.com/repos/${USERNAME}/${repo.name}/releases/latest`,
      ).catch(() => null),
      !repo.description
        ? ghFetch(
            `https://api.github.com/repos/${USERNAME}/${repo.name}/readme`,
            { raw: true },
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const readmeSummary = extractReadmeSummary(readmeRaw);
    const category = inferCategory(repo);
    const liveUrl =
      repo.homepage ||
      (repo.has_pages
        ? `https://${USERNAME.toLowerCase()}.github.io/${repo.name}/`
        : "");

    return {
      id: repo.id,
      name: repo.name,
      fullName: repo.full_name,
      description: repo.description || "",
      readmeSummary,
      category,
      htmlUrl: repo.html_url,
      homepage: liveUrl,
      language: repo.language || null,
      languages: languages || {},
      topics: Array.isArray(repo.topics) ? repo.topics : [],
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      watchers: repo.watchers_count || 0,
      openIssues: repo.open_issues_count || 0,
      sizeKb: repo.size || 0,
      isFork: Boolean(repo.fork),
      isArchived: Boolean(repo.archived),
      hasPages: Boolean(repo.has_pages),
      license: repo.license?.spdx_id || repo.license?.name || null,
      defaultBranch: repo.default_branch || "main",
      latestRelease: release
        ? {
            tag: release.tag_name,
            name: release.name || release.tag_name,
            publishedAt: release.published_at,
            url: release.html_url,
          }
        : null,
      createdAt: repo.created_at,
      updatedAt: repo.updated_at,
      pushedAt: repo.pushed_at,
    };
  });

  // Sort by pushedAt descending
  enriched.sort(
    (a, b) => new Date(b.pushedAt).getTime() - new Date(a.pushedAt).getTime(),
  );

  // Aggregate language bytes across non-fork repos (fallback to all if needed)
  const languageTotals = {};
  for (const r of enriched) {
    if (r.languages && Object.keys(r.languages).length > 0) {
      for (const [lang, bytes] of Object.entries(r.languages)) {
        languageTotals[lang] = (languageTotals[lang] || 0) + bytes;
      }
    } else if (r.language) {
      languageTotals[r.language] = (languageTotals[r.language] || 0) + 1;
    }
  }

  const profileData = {
    login: user.login,
    name: user.name || user.login,
    bio: user.bio || "",
    location: user.location || "Denmark",
    blog: user.blog || `https://${USERNAME.toLowerCase()}.github.io/`,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
    publicRepos: enriched.length,
    followers: user.followers || 0,
    following: user.following || 0,
    syncedAt: new Date().toISOString(),
  };

  const reposPayload = {
    username: USERNAME,
    syncedAt: profileData.syncedAt,
    totalCount: enriched.length,
    totalStars: enriched.reduce((sum, r) => sum + r.stars, 0),
    totalForks: enriched.reduce((sum, r) => sum + r.forks, 0),
    languageTotals,
    repos: enriched,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(
    path.join(DATA_DIR, "profile.json"),
    `${JSON.stringify(profileData, null, 2)}\n`,
    "utf8",
  );
  await fs.writeFile(
    path.join(DATA_DIR, "repos.json"),
    `${JSON.stringify(reposPayload, null, 2)}\n`,
    "utf8",
  );
  await fs.writeFile(
    path.join(ROOT_DIR, "feed.xml"),
    buildRssFeed(profileData, enriched),
    "utf8",
  );

  console.log(
    `Synced ${enriched.length} repositories (${reposPayload.totalStars} stars) to data/repos.json`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
