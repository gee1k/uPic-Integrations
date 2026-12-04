import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCRIPT_PATH,
  buildUploadCommandArgs,
  parseUploadedURLs,
  resolveScriptPath,
  sanitizeFilename,
} from "../src/uploader";

describe("uploader helpers", () => {
  it("builds safe upic-upload.sh arguments", () => {
    expect(buildUploadCommandArgs(DEFAULT_SCRIPT_PATH, ["/tmp/a.png"])).toEqual([
      DEFAULT_SCRIPT_PATH,
      "--",
      "/tmp/a.png",
    ]);

    expect(
      buildUploadCommandArgs(DEFAULT_SCRIPT_PATH, ["/tmp/a.png", "/tmp/b.png"], {
        shortcutName: "Upload to R2",
        batch: true,
      })
    ).toEqual([DEFAULT_SCRIPT_PATH, "-s", "Upload to R2", "--batch", "--", "/tmp/a.png", "/tmp/b.png"]);
  });

  it("parses clean http(s) URLs from stdout", () => {
    const urls = parseUploadedURLs(
      "\nhttps://r2.svend.cc/2026/a.png\r\n  \nhttps://r2.svend.cc/2026/b.webp\n"
    );
    expect(urls).toEqual([
      "https://r2.svend.cc/2026/a.png",
      "https://r2.svend.cc/2026/b.webp",
    ]);
  });

  it("resolves default and custom script paths", () => {
    expect(resolveScriptPath("")).toBe(DEFAULT_SCRIPT_PATH);
    expect(resolveScriptPath("  /custom/upic-upload.sh  ")).toBe("/custom/upic-upload.sh");
  });

  it("sanitizes unsafe filenames", () => {
    expect(sanitizeFilename("../weird:name?.png")).toBe("weird_name_.png");
    expect(sanitizeFilename("...", "png")).toBe("...");
    expect(sanitizeFilename("..", "png")).toMatch(/^upic-\d+\.png$/);
  });
});
