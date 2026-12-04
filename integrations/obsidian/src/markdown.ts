const IMAGE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "svg",
  "bmp",
  "heic",
  "heif",
  "ico",
  "tif",
  "tiff",
]);

export interface LocalImageMatch {
  kind: "wikilink" | "markdown";
  raw: string;
  start: number;
  end: number;
  target: string;
  alt: string;
  aliasOrSize?: string;
}

export interface RemoteImageMatch {
  raw: string;
  start: number;
  end: number;
  url: string;
  alt: string;
}

export interface TextReplacement {
  start: number;
  end: number;
  replacement: string;
}

export function isImagePath(filePath: string): boolean {
  const clean = filePath.split("?")[0].split("#")[0];
  const dot = clean.lastIndexOf(".");
  if (dot < 0) return false;
  return IMAGE_EXTENSIONS.has(clean.slice(dot + 1).toLowerCase());
}

/**
 * Replaces fenced code blocks and inline code spans with spaces of identical
 * character length so offsets remain exact while code examples are ignored.
 */
export function maskCodeRegions(markdown: string): string {
  const chars = Array.from(markdown);
  const len = chars.length;
  let i = 0;

  while (i < len) {
    // Check fenced code block at start of line
    const atLineStart = i === 0 || chars[i - 1] === "\n";
    if (atLineStart) {
      let lead = i;
      while (lead < len && (chars[lead] === " " || chars[lead] === "\t")) {
        lead += 1;
      }
      if (lead < len && (chars[lead] === "`" || chars[lead] === "~")) {
        const fenceChar = chars[lead];
        let fenceLen = 0;
        while (lead + fenceLen < len && chars[lead + fenceLen] === fenceChar) {
          fenceLen += 1;
        }
        if (fenceLen >= 3) {
          // Find end of opening fence line
          let pos = lead + fenceLen;
          while (pos < len && chars[pos] !== "\n") {
            pos += 1;
          }
          // Advance line by line until closing fence or EOF
          while (pos < len) {
            if (chars[pos] === "\n") {
              pos += 1;
            }
            const lineStart = pos;
            let p = lineStart;
            while (p < len && (chars[p] === " " || chars[p] === "\t")) {
              p += 1;
            }
            let closeLen = 0;
            while (p + closeLen < len && chars[p + closeLen] === fenceChar) {
              closeLen += 1;
            }
            let tail = p + closeLen;
            while (tail < len && (chars[tail] === " " || chars[tail] === "\t" || chars[tail] === "\r")) {
              tail += 1;
            }
            const isClosing = closeLen >= fenceLen && (tail >= len || chars[tail] === "\n");
            while (pos < len && chars[pos] !== "\n") {
              pos += 1;
            }
            if (isClosing) {
              break;
            }
          }
          for (let k = i; k < pos; k++) {
            if (chars[k] !== "\n") chars[k] = " ";
          }
          i = pos;
          continue;
        }
      }
    }

    // Inline code span
    if (chars[i] === "`") {
      let tickLen = 0;
      while (i + tickLen < len && chars[i + tickLen] === "`") {
        tickLen += 1;
      }
      let end = i + tickLen;
      let found = -1;
      while (end < len) {
        if (chars[end] === "`") {
          let closeTicks = 0;
          while (end + closeTicks < len && chars[end + closeTicks] === "`") {
            closeTicks += 1;
          }
          if (closeTicks === tickLen) {
            found = end + closeTicks;
            break;
          }
          end += closeTicks;
          continue;
        }
        end += 1;
      }
      if (found !== -1) {
        for (let k = i; k < found; k++) {
          if (chars[k] !== "\n") chars[k] = " ";
        }
        i = found;
        continue;
      }
      i += tickLen;
      continue;
    }

    i += 1;
  }

  return chars.join("");
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function extractLocalImages(markdown: string): LocalImageMatch[] {
  const masked = maskCodeRegions(markdown);
  const matches: LocalImageMatch[] = [];

  // 1. Obsidian Wiki-link images: ![[target]] or ![[target|aliasOrSize]]
  const wikiRegex = /!\[\[([^\[\]\n|]+?)(?:\|([^\[\]\n]*))?\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = wikiRegex.exec(masked)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const raw = markdown.slice(start, end);
    const originalMatch = /^!\[\[([^\[\]\n|]+?)(?:\|([^\[\]\n]*))?\]\]$/.exec(raw);
    if (!originalMatch) continue;
    const target = originalMatch[1].trim();
    const aliasOrSize = originalMatch[2]?.trim() || undefined;
    if (!target || /^https?:\/\//i.test(target) || !isImagePath(target)) continue;
    matches.push({
      kind: "wikilink",
      raw,
      start,
      end,
      target,
      alt: "",
      aliasOrSize,
    });
  }

  // 2. Standard Markdown images: ![alt](<path>) or ![alt](path "title")
  const mdRegex = /!\[([^\]]*)\]\((?:<([^>\n]+)>|([^)\s\n]+))(?:\s+(?:"[^"]*"|'[^']*'))?\)/g;
  while ((m = mdRegex.exec(masked)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const raw = markdown.slice(start, end);
    const originalMatch = /^!\[([^\]]*)\]\((?:<([^>\n]+)>|([^)\s\n]+))(?:\s+(?:"[^"]*"|'[^']*'))?\)$/.exec(raw);
    if (!originalMatch) continue;
    const alt = originalMatch[1];
    const rawTarget = (originalMatch[2] ?? originalMatch[3] ?? "").trim();
    if (
      !rawTarget ||
      /^https?:\/\//i.test(rawTarget) ||
      /^data:/i.test(rawTarget) ||
      rawTarget.startsWith("#")
    ) {
      continue;
    }
    const decoded = safeDecodeURIComponent(rawTarget.replace(/^file:\/\//i, ""));
    if (!isImagePath(decoded)) continue;
    matches.push({
      kind: "markdown",
      raw,
      start,
      end,
      target: decoded,
      alt,
    });
  }

  return matches.sort((a, b) => a.start - b.start);
}

export function parseDomainList(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((entry) => entry.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter((entry) => entry.length > 0);
}

export function isIgnoredDomain(urlString: string, ignoredDomains: string[]): boolean {
  if (ignoredDomains.length === 0) return false;
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return ignoredDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export function extractRemoteImages(markdown: string, ignoredDomains: string[] = []): RemoteImageMatch[] {
  const masked = maskCodeRegions(markdown);
  const matches: RemoteImageMatch[] = [];
  const mdRegex = /!\[([^\]]*)\]\((?:<(https?:\/\/[^>\n]+)>|(https?:\/\/[^)\s\n]+))(?:\s+(?:"[^"]*"|'[^']*'))?\)/gi;
  let m: RegExpExecArray | null;
  while ((m = mdRegex.exec(masked)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const raw = markdown.slice(start, end);
    const originalMatch = /^!\[([^\]]*)\]\((?:<(https?:\/\/[^>\n]+)>|(https?:\/\/[^)\s\n]+))(?:\s+(?:"[^"]*"|'[^']*'))?\)$/i.exec(
      raw
    );
    if (!originalMatch) continue;
    const alt = originalMatch[1];
    const url = (originalMatch[2] ?? originalMatch[3] ?? "").trim();
    if (!url || isIgnoredDomain(url, ignoredDomains)) continue;
    matches.push({
      raw,
      start,
      end,
      url,
      alt,
    });
  }
  return matches.sort((a, b) => a.start - b.start);
}

export function formatMarkdownImage(alt: string, url: string, aliasOrSize?: string): string {
  const trimmedAlt = alt.trim();
  const trimmedAlias = aliasOrSize?.trim();
  let label = trimmedAlt;
  if (trimmedAlias) {
    label = trimmedAlt ? `${trimmedAlt}|${trimmedAlias}` : `|${trimmedAlias}`;
  }
  const safeTarget = /[\s()<>]/.test(url) ? `<${url}>` : url;
  return `![${label}](${safeTarget})`;
}

export function formatMarkdownLink(label: string, url: string): string {
  const safeTarget = /[\s()<>]/.test(url) ? `<${url}>` : url;
  return `[${label}](${safeTarget})`;
}

export function applyReplacements(markdown: string, replacements: TextReplacement[]): string {
  const sorted = [...replacements].sort((a, b) => b.start - a.start);
  let output = markdown;
  for (const item of sorted) {
    output = output.slice(0, item.start) + item.replacement + output.slice(item.end);
  }
  return output;
}
