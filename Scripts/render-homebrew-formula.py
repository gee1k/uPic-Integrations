#!/usr/bin/env python3
"""Render Homebrew Formula/upic.rb from a release tag and tarball SHA-256."""

from __future__ import annotations

import argparse
import hashlib
from pathlib import Path

TEMPLATE = '''class Upic < Formula
  desc "Companion CLI and STDIO MCP bridge for uPic 2.x on macOS"
  homepage "https://upic.svend.cc"
  url "https://github.com/gee1k/uPic-Integrations/releases/download/{tag}/uPic-cli-macos.tar.gz"
  version "{version}"
  sha256 "{sha256}"
  license "MIT"

  depends_on :macos

  def install
    bin.install "upic"
  end

  def caveats
    <<~EOS
      Enable Local Service in uPic → Settings → Integrations → AI & CLI before using the CLI or MCP bridge.
      Run `upic status` to verify the connection or `upic mcp` for STDIO MCP clients.
    EOS
  end

  test do
    assert_match "upic", shell_output("#{{bin}}/upic --version")
  end
end
'''


def main() -> int:
    parser = argparse.ArgumentParser(description="Render Homebrew formula for upic CLI.")
    parser.add_argument("--tag", required=True, help="Release tag such as v2.1.0")
    parser.add_argument("--tarball", required=True, type=Path, help="Path to uPic-cli-macos.tar.gz")
    parser.add_argument("--output", required=True, type=Path, help="Output path for upic.rb")
    args = parser.parse_args()

    tag = args.tag.strip()
    version = tag[1:] if tag.startswith("v") else tag
    digest = hashlib.sha256(args.tarball.read_bytes()).hexdigest()

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        TEMPLATE.format(tag=tag, version=version, sha256=digest),
        encoding="utf-8",
    )
    print(f"Rendered {args.output} (version={version}, sha256={digest})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
