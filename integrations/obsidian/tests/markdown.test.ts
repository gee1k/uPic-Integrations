import { describe, expect, it } from "vitest";
import {
  applyReplacements,
  extractLocalImages,
  extractRemoteImages,
  formatMarkdownImage,
  formatMarkdownLink,
  isIgnoredDomain,
  isImagePath,
  maskCodeRegions,
  parseDomainList,
} from "../src/markdown";

describe("markdown image extraction", () => {
  it("detects standard image extensions", () => {
    expect(isImagePath("attachments/shot.PNG")).toBe(true);
    expect(isImagePath("photo.webp?width=400")).toBe(true);
    expect(isImagePath("document.pdf")).toBe(false);
    expect(isImagePath("README")).toBe(false);
  });

  it("extracts wiki-link and markdown local images while ignoring code blocks and inline code", () => {
    const md = [
      "# Note",
      "",
      "Inline code `![[ignored-inline.png]]` and `![alt](ignored.jpg)`.",
      "",
      "```markdown",
      "![[ignored-fenced.png]]",
      "![alt](ignored-fenced.jpg)",
      "```",
      "",
      "![[Pasted image 2026.png]]",
      "![[folder/diagram.webp|480]]",
      "![Cover](assets/my%20cover.png)",
      "![Spaced](<assets/with spaces.jpg>)",
      "![Remote](https://cdn.example.com/a.png)",
      "![Doc](attachments/spec.pdf)",
    ].join("\n");

    const matches = extractLocalImages(md);
    expect(matches).toHaveLength(4);
    expect(matches[0]).toMatchObject({
      kind: "wikilink",
      target: "Pasted image 2026.png",
      aliasOrSize: undefined,
    });
    expect(matches[1]).toMatchObject({
      kind: "wikilink",
      target: "folder/diagram.webp",
      aliasOrSize: "480",
    });
    expect(matches[2]).toMatchObject({
      kind: "markdown",
      target: "assets/my cover.png",
      alt: "Cover",
    });
    expect(matches[3]).toMatchObject({
      kind: "markdown",
      target: "assets/with spaces.jpg",
      alt: "Spaced",
    });
  });

  it("masks fenced tilde blocks without shifting offsets", () => {
    const md = "~~~\n![[code.png]]\n~~~\n![[real.png]]";
    const masked = maskCodeRegions(md);
    expect(masked.length).toBe(md.length);
    const matches = extractLocalImages(md);
    expect(matches).toHaveLength(1);
    expect(matches[0].target).toBe("real.png");
    expect(md.slice(matches[0].start, matches[0].end)).toBe("![[real.png]]");
  });

  it("extracts remote images and honors ignored domains", () => {
    const md = [
      "![mine](https://r2.svend.cc/2026/a.png)",
      "![sub](https://img.r2.svend.cc/b.png)",
      "![other](https://example.org/pic.jpg)",
      "`![inline](https://example.org/skip.png)`",
    ].join("\n");

    const ignored = parseDomainList("r2.svend.cc, https://cdn.example.net/path");
    expect(ignored).toEqual(["r2.svend.cc", "cdn.example.net"]);
    expect(isIgnoredDomain("https://img.r2.svend.cc/b.png", ignored)).toBe(true);
    expect(isIgnoredDomain("https://example.org/pic.jpg", ignored)).toBe(false);

    const matches = extractRemoteImages(md, ignored);
    expect(matches).toHaveLength(1);
    expect(matches[0].url).toBe("https://example.org/pic.jpg");
  });

  it("formats markdown links and applies reverse-order replacements accurately", () => {
    expect(formatMarkdownImage("", "https://r2.svend.cc/a.png")).toBe("![](https://r2.svend.cc/a.png)");
    expect(formatMarkdownImage("", "https://r2.svend.cc/a.png", "320")).toBe(
      "![|320](https://r2.svend.cc/a.png)"
    );
    expect(formatMarkdownImage("Chart", "https://r2.svend.cc/a (1).png")).toBe(
      "![Chart](<https://r2.svend.cc/a (1).png>)"
    );
    expect(formatMarkdownLink("report.pdf", "https://r2.svend.cc/report.pdf")).toBe(
      "[report.pdf](https://r2.svend.cc/report.pdf)"
    );

    const original = "A ![[1.png]] B ![[2.png|200]] C";
    const matches = extractLocalImages(original);
    const replaced = applyReplacements(original, [
      {
        start: matches[0].start,
        end: matches[0].end,
        replacement: formatMarkdownImage("", "https://r2.svend.cc/1.png"),
      },
      {
        start: matches[1].start,
        end: matches[1].end,
        replacement: formatMarkdownImage("", "https://r2.svend.cc/2.png", matches[1].aliasOrSize),
      },
    ]);
    expect(replaced).toBe("A ![](https://r2.svend.cc/1.png) B ![|200](https://r2.svend.cc/2.png) C");
  });
});
