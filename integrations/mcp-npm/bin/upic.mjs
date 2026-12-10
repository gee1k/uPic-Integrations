#!/usr/bin/env node
import path from "node:path";
import { runCLI } from "../src/cli.mjs";

const invokedAs = path.basename(process.argv[1] || "").toLowerCase();
const defaultToMCP = invokedAs.includes("mcp");

const result = await runCLI(process.argv.slice(2), { defaultToMCP });
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.exitCode);
