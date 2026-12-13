# Mosberg.GitHub.io

Self-updating, automatically loading GitHub Pages portfolio showcasing all of [Mosberg](https://github.com/Mosberg)'s other public GitHub repositories.

## How Self-Updating Works

1. **GitHub Actions Sync (`.github/workflows/update-repos.yml`)**: Runs every 6 hours (and on manual `workflow_dispatch`) via `scripts/sync-repos.mjs` to fetch all public repositories (excluding `Mosberg.GitHub.io`), language byte breakdowns, latest releases, and README summaries into `data/repos.json`, `data/profile.json`, and `feed.xml`.
2. **Live Client Hydration (`scripts/app.js`)**: Renders immediately from `data/repos.json` and automatically hydrates fresh updates from the GitHub REST API (`api.github.com/users/Mosberg/repos`) with a 10-minute client cache and live `README.md` inspection modal.

## Local Preview

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

To re-sync repository data locally:

```bash
node scripts/sync-repos.mjs
```

To regenerate brand icons, covers, and Open Graph assets:

```bash
python scripts/generate-assets.py
```
