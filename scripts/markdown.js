/**
 * Lightweight, XSS-safe Markdown-to-HTML renderer for GitHub README previews.
 * Rewrites relative image/link URLs to GitHub raw/blob URLs for the target repo.
 */

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveUrl(url, repo, isImage = false) {
  const clean = url.trim();
  if (/^(https?:|mailto:|#)/i.test(clean)) return clean;
  const rel = clean.replace(/^\.?\//, "");
  const branch = repo.defaultBranch || "main";
  if (isImage) {
    return `https://raw.githubusercontent.com/${repo.fullName}/${branch}/${rel}`;
  }
  return `${repo.htmlUrl}/blob/${branch}/${rel}`;
}

function renderInline(text, repo) {
  let out = escapeHtml(text);
  // Images: ![alt](url)
  out = out.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    (_, alt, url) => {
      const src = escapeHtml(resolveUrl(url, repo, true));
      return `<img src="${src}" alt="${alt}" loading="lazy" style="max-height:280px;border-radius:8px;margin:0.4rem 0;" />`;
    },
  );
  // Links: [text](url)
  out = out.replace(
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    (_, label, url) => {
      const href = escapeHtml(resolveUrl(url, repo, false));
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
  );
  // Inline code
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Bold & italic
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return out;
}

export function renderMarkdown(md, repo) {
  if (!md) return "<p>No README content available.</p>";
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const html = [];
  let inCode = false;
  let codeLines = [];
  let inList = false;
  let para = [];

  const flushPara = () => {
    if (para.length) {
      html.push(`<p>${renderInline(para.join(" "), repo)}</p>`);
      para = [];
    }
  };
  const closeList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      flushPara();
      closeList();
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        inCode = false;
        html.push(
          `<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
        );
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    if (!trimmed) {
      flushPara();
      closeList();
      continue;
    }

    // Skip raw HTML comment/badge blocks cleanly
    if (trimmed.startsWith("<!--") && trimmed.endsWith("-->")) continue;
    if (
      /^<\/?(div|p|img|a|br|hr|table|tr|td|th|details|summary|picture|source)\b/i.test(
        trimmed,
      )
    ) {
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushPara();
      closeList();
      const lvl = Math.min(heading[1].length + 1, 5);
      html.push(`<h${lvl}>${renderInline(heading[2], repo)}</h${lvl}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushPara();
      closeList();
      html.push("<hr />");
      continue;
    }

    const listItem = trimmed.match(/^[-*+]\s+(.+)$/);
    if (listItem) {
      flushPara();
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${renderInline(listItem[1], repo)}</li>`);
      continue;
    }

    if (trimmed.startsWith(">")) {
      flushPara();
      closeList();
      html.push(
        `<blockquote>${renderInline(trimmed.replace(/^>\s?/, ""), repo)}</blockquote>`,
      );
      continue;
    }

    para.push(trimmed);
  }

  flushPara();
  closeList();
  if (inCode && codeLines.length) {
    html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
  }

  return html.join("\n");
}
