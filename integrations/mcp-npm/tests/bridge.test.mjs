import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createStdioBridge, sensitivePathReason } from "../src/bridge.mjs";
import { runCLI } from "../src/cli.mjs";

test("sensitivePathReason blocks secrets and permits safe images", () => {
  assert.ok(sensitivePathReason("/Users/alice/.ssh/id_ed25519"));
  assert.ok(sensitivePathReason("/Users/alice/app/.env"));
  assert.ok(sensitivePathReason("/Users/alice/cert.pem"));
  assert.equal(sensitivePathReason("/Users/alice/app/.env.example"), null);
  assert.equal(sensitivePathReason("/Users/alice/blog/shot.png"), null);
});

test("stdio bridge forwards MCP and streams upload_files preserving partial results", async () => {
  const token = "upic_mcp_npm_test";
  const server = http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, app: "uPic" }));
      return;
    }
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false }));
      return;
    }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);

    if (req.method === "POST" && req.url === "/v1/upload") {
      const filename = decodeURIComponent(req.headers["x-upic-filename"] || "upload.bin");
      const url = `https://cdn.example.invalid/${filename}`;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        ok: true,
        summary: `${filename}: ${url}`,
        result: {
          destinationID: "dest-1",
          destinationName: "Blog R2",
          linkFormat: "url",
          copiedToClipboard: false,
          succeededCount: 1,
          failedCount: 0,
          items: [{ input: filename, filename, status: "succeeded", url, formattedLink: url, uploadedByteCount: body.length }]
        }
      }));
      return;
    }
    if (req.method === "POST" && req.url === "/mcp") {
      const rpc = JSON.parse(body.toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result: { protocolVersion: "2025-11-25" } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "upic-mcp-npm-"));
  const descriptor = path.join(tempDir, "connection.json");
  const goodFile = path.join(tempDir, "hero.png");
  const secretFile = path.join(tempDir, ".env");
  const payload = Buffer.alloc(256 * 1024, 0x42);
  fs.writeFileSync(goodFile, payload);
  fs.writeFileSync(secretFile, "API_KEY=secret");
  fs.writeFileSync(descriptor, JSON.stringify({ enabled: true, host: "127.0.0.1", port, token }));

  try {
    const bridge = createStdioBridge({
      env: {},
      descriptorPaths: [descriptor],
      wakeApp: () => false
    });

    const init = await bridge.handleLine(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }));
    assert.equal(init.result.protocolVersion, "2025-11-25");

    const upload = await bridge.handleLine(JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "upload_files", arguments: { paths: [goodFile, secretFile], link_format: "url" } }
    }));
    assert.equal(upload.result.isError, false);
    assert.equal(upload.result.structuredContent.succeededCount, 1);
    assert.equal(upload.result.structuredContent.failedCount, 1);
    assert.equal(upload.result.structuredContent.items[0].url, "https://cdn.example.invalid/hero.png");
    assert.equal(upload.result.structuredContent.items[0].uploadedByteCount, payload.length);
    assert.equal(upload.result.structuredContent.items[1].errorCode, "SENSITIVE_PATH_BLOCKED");

    const cliUpload = await runCLI(["upload", goodFile, "--format", "url"], {
      env: {},
      descriptorPaths: [descriptor],
      wakeApp: () => false,
    });
    assert.equal(cliUpload.exitCode, 0);
    assert.equal(cliUpload.stdout.trim(), "https://cdn.example.invalid/hero.png");

    // Verify package.json bin resolution works for `npx -y @upic/mcp`
    const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const binValues = new Set(Object.values(pkg.bin));
    assert.equal(binValues.size, 1, "All bin entries must share one file so `npx @upic/mcp` resolves deterministically");
    assert.equal(Object.keys(pkg.bin)[0], "upic-mcp", "First bin entry must default `npx @upic/mcp` to the STDIO MCP bridge");
    assert.equal(pkg.publishConfig?.access, "public");
  } finally {
    server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("bin entrypoint serves STDIO MCP when invoked as upic-mcp and CLI help when invoked as upic", async () => {
  const { spawn } = await import("node:child_process");
  const runProc = (cmd, args, { input = "", env = process.env } = {}) =>
    new Promise((resolve, reject) => {
      const child = spawn(cmd, args, { env, stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      child.on("error", reject);
      child.on("close", (code) => resolve({ code, stdout, stderr }));
      if (input) child.stdin.write(input);
      child.stdin.end();
    });

  const token = "upic_mcp_bin_test";
  const server = http.createServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, app: "uPic" }));
      return;
    }
    if (req.method === "POST" && req.url === "/mcp") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const rpc = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result: { ok: true } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "upic-bin-test-"));
  const binPath = path.resolve(new URL("../bin/upic.mjs", import.meta.url).pathname);
  const upicLink = path.join(tempDir, "upic");
  const mcpLink = path.join(tempDir, "upic-mcp");
  fs.symlinkSync(binPath, upicLink);
  fs.symlinkSync(binPath, mcpLink);

  try {
    const ver = await runProc(upicLink, ["--version"]);
    assert.equal(ver.code, 0);
    assert.match(ver.stdout, /upic 2\.1\.3/);

    const help = await runProc(upicLink, []);
    assert.equal(help.code, 0);
    assert.match(help.stdout, /USAGE:/);

    const mcp = await runProc(mcpLink, [], {
      input: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ping" }) + "\n",
      env: { ...process.env, UPIC_MCP_URL: `http://127.0.0.1:${port}`, UPIC_MCP_TOKEN: token },
    });
    assert.equal(mcp.code, 0, mcp.stderr);
    const parsed = JSON.parse(mcp.stdout.trim());
    assert.equal(parsed.id, 7);
    assert.equal(parsed.result.ok, true);

    const npxMcp = await runProc(upicLink, [], {
      input: JSON.stringify({ jsonrpc: "2.0", id: 8, method: "ping" }) + "\n",
      env: {
        ...process.env,
        npm_command: "exec",
        npm_lifecycle_event: "npx",
        UPIC_MCP_URL: `http://127.0.0.1:${port}`,
        UPIC_MCP_TOKEN: token,
      },
    });
    assert.equal(npxMcp.code, 0, npxMcp.stderr);
    const parsedNpx = JSON.parse(npxMcp.stdout.trim());
    assert.equal(parsedNpx.id, 8);
    assert.equal(parsedNpx.result.ok, true);
  } finally {
    server.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
