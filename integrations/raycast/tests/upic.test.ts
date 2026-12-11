import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCRIPT_PATH,
  buildCLICommandArgs,
  buildRemoteURLRoute,
  buildUploadArgs,
  formatUploadedLinks,
  isValidHttpURL,
  parseUploadedURLs,
  resolveScriptPath,
  uploadFilesWithUPic,
} from "../src/upic";

describe("raycast uPic helpers", () => {
  it("builds safe upic CLI arguments", () => {
    expect(buildCLICommandArgs(["/tmp/shot.png"])).toEqual([
      "upload",
      "--format",
      "url",
      "--",
      "/tmp/shot.png",
    ]);
    expect(buildCLICommandArgs(["/tmp/a.png"], "Blog R2")).toEqual([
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
    const token = "upic_raycast_test_token";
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
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "raycast-upic-test-"));
    try {
      const connFile = path.join(tmp, "connection.json");
      const img = path.join(tmp, "demo.png");
      const payload = Buffer.alloc(256 * 1024, 0xab);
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
    const token = "upic_raycast_abort_token";
    const server = http.createServer(async (req, res) => {
      if (req.method === "GET" && req.url === "/v1/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.method === "POST" && req.url === "/v1/upload" && req.headers.authorization === `Bearer ${token}`) {
        for await (const _ of req) {
          // drain body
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
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "raycast-upic-abort-"));
    try {
      const connFile = path.join(tmp, "connection.json");
      const img = path.join(tmp, "demo.png");
      fs.writeFileSync(img, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      fs.writeFileSync(connFile, JSON.stringify({ enabled: true, host: "127.0.0.1", port, token }));
      await expect(
        uploadFilesWithUPic([img], {
          connectionFilePath: connFile,
          cliPath: null,
        }),
      ).rejects.toThrow();
    } finally {
      server.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("builds safe upload arguments", () => {
    expect(buildUploadArgs(DEFAULT_SCRIPT_PATH, ["/tmp/shot.png"])).toEqual([
      DEFAULT_SCRIPT_PATH,
      "--",
      "/tmp/shot.png",
    ]);
    expect(buildUploadArgs(DEFAULT_SCRIPT_PATH, ["/tmp/a.png"], "Upload to R2")).toEqual([
      DEFAULT_SCRIPT_PATH,
      "-s",
      "Upload to R2",
      "--",
      "/tmp/a.png",
    ]);
    expect(buildUploadArgs(DEFAULT_SCRIPT_PATH, ["/tmp/a.png"], "", "Blog R2")).toEqual([
      DEFAULT_SCRIPT_PATH,
      "-t",
      "Blog R2",
      "--",
      "/tmp/a.png",
    ]);
  });

  it("parses uploaded URLs cleanly", () => {
    expect(parseUploadedURLs("https://r2.svend.cc/1.png\nhttps://r2.svend.cc/2.webp\n")).toEqual([
      "https://r2.svend.cc/1.png",
      "https://r2.svend.cc/2.webp",
    ]);
  });

  it("formats URL and Markdown links for images and non-images", () => {
    expect(
      formatUploadedLinks(
        ["/tmp/a.png", "/tmp/report.pdf"],
        ["https://r2.svend.cc/a.png", "https://r2.svend.cc/report.pdf"],
        "url"
      )
    ).toBe("https://r2.svend.cc/a.png\nhttps://r2.svend.cc/report.pdf");

    expect(
      formatUploadedLinks(
        ["/tmp/a.png", "/tmp/report.pdf"],
        ["https://r2.svend.cc/a.png", "https://r2.svend.cc/report.pdf"],
        "markdown"
      )
    ).toBe("![](https://r2.svend.cc/a.png)\n[report.pdf](https://r2.svend.cc/report.pdf)");

    expect(
      formatUploadedLinks(
        ["/tmp/report].pdf", "/tmp/a[1]\\b.txt"],
        ["https://r2.svend.cc/report.pdf", "https://r2.svend.cc/ab.txt"],
        "markdown"
      )
    ).toBe("[report\\].pdf](https://r2.svend.cc/report.pdf)\n[a\\[1\\]\\\\b.txt](https://r2.svend.cc/ab.txt)");
  });

  it("validates HTTP(S) URLs and builds upic://upload-url routes", () => {
    expect(isValidHttpURL("https://example.com/a.png")).toBe(true);
    expect(isValidHttpURL("file:///tmp/a.png")).toBe(false);
    expect(isValidHttpURL("not-a-url")).toBe(false);

    expect(buildRemoteURLRoute("https://example.com/a.png")).toBe(
      "upic://upload-url?url=https%3A%2F%2Fexample.com%2Fa.png"
    );
    expect(buildRemoteURLRoute("https://example.com/a.png", "Cloudflare R2")).toBe(
      "upic://upload-url?url=https%3A%2F%2Fexample.com%2Fa.png&target=Cloudflare+R2"
    );
    expect(() => buildRemoteURLRoute("javascript:alert(1)")).toThrow();
  });

  it("resolves default and custom script paths", () => {
    expect(resolveScriptPath("")).toBe(DEFAULT_SCRIPT_PATH);
    expect(resolveScriptPath("/opt/upic.sh")).toBe("/opt/upic.sh");
  });
});
