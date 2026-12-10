#!/usr/bin/env node
import path from "node:path";
import { runCLI } from "../src/cli.mjs";

const invokedPath = String(process.argv[1] || "");
const invokedAs = path.basename(invokedPath).toLowerCase();
const viaEphemeralRunner =
  process.env.npm_lifecycle_event === "npx" ||
  process.env.npm_command === "exec" ||
  process.env.npm_command === "dlx" ||
  /[/\\](_npx|dlx|bunx-[^/\\]+)[/\\]/.test(invokedPath);
const defaultToMCP = invokedAs.includes("mcp") || viaEphemeralRunner;

const result = await runCLI(process.argv.slice(2), { defaultToMCP });
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.exitCode);
