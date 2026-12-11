import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCRIPT_PATH,
  buildCLICommandArgs,
  buildUploadCommandArgs,
  parseUploadedURLs,
  resolveScriptPath,
  sanitizeFilename,
  uploadFilesWithUPic,
} from "../src/uploader";

describe("uploader helpers", () => {
  it("builds safe upic CLI arguments", () => {
    expect(buildCLICommandArgs(["/tmp/a.png"])).toEqual(["upload", "--format", "url", "--", "/tmp/a.png"]);
    expect(buildCLICommandArgs(["/tmp/a.png"], { destinationName: "Blog R2" })).toEqual([
      "upload",
      "--format",
      "url",
      "--target",
      "Blog R2",
      "--",
      "/tmp/a.png",
    ]);
  });

  it("uploads directly via local service when enabled without Shortcuts", async () => {
    if (process.platform !== "darwin") return;
    const token = "upic_mcp_obsidian_test";
    let receivedLength = 0;
    let receivedHeaderLength: string | undefined;
    const server = http.createServer(async (req, res) => {
      if (req.method === "GET" && req.url === "/v1/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.method === "POST" && req.url === "/v1/upload" && req.headers.authorization === `Bearer ${token}`) {
        receivedHeaderLength = req.headers["content-length"];
        for await (const chunk of req) {
          receivedLength += (chunk as Buffer).length;
        }
        const filename = decodeURIComponent(String(req.headers["x-upic-filename"] || "a.png"));
        const dest = decodeURIComponent(String(req.headers["x-upic-destination"] || ""));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            ok: true,
            result: {
              items: [{ status: "succeeded", url: `https://r2.example.invalid/${dest}/${filename}` }],
            },
          })
        );
        return;
      }
      res.writeHead(401);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "obs-upic-test-"));
    try {
      const connFile = path.join(tmp, "connection.json");
      const img = path.join(tmp, "demo.png");
      const payload = Buffer.alloc(256 * 1024, 0xcd);
      fs.writeFileSync(img, payload);
      fs.writeFileSync(connFile, JSON.stringify({ enabled: true, host: "127.0.0.1", port, token }));
      const urls = await uploadFilesWithUPic([img], {
        destinationName: "Blog",
        connectionFilePath: connFile,
        cliPath: null,
      });
      expect(urls).toEqual(["https://r2.example.invalid/Blog/demo.png"]);
      expect(receivedLength).toBe(payload.length);
      expect(receivedHeaderLength).toBe(String(payload.length));
    } finally {
      server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("rejects promptly when local service interrupts the response mid-stream", async () => {
    if (process.platform !== "darwin") return;
    const token = "upic_mcp_obsidian_abort";
    const server = http.createServer(async (req, res) => {
      if (req.method === "GET" && req.url === "/v1/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.method === "POST" && req.url === "/v1/upload" && req.headers.authorization === `Bearer ${token}`) {
        for await (const _ of req) {
          // drain
        }
        res.writeHead(200, { "Content-Type": "application/json", "Content-Length": "100" });
        res.write('{"ok":');
        res.socket?.destroy();
        return;
      }
      res.writeHead(401);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "obs-upic-abort-"));
    try {
      const connFile = path.join(tmp, "connection.json");
      const img = path.join(tmp, "demo.png");
      fs.writeFileSync(img, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      fs.writeFileSync(connFile, JSON.stringify({ enabled: true, host: "127.0.0.1", port, token }));
      await expect(
        uploadFilesWithUPic([img], {
          connectionFilePath: connFile,
          cliPath: null,
        })
      ).rejects.toThrow();
    } finally {
      server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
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
