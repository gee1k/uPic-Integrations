class Upic < Formula
  desc "Companion CLI and STDIO MCP bridge for uPic 2.x on macOS"
  homepage "https://upic.svend.cc"
  url "https://github.com/gee1k/uPic-Integrations/releases/download/v2.1.2/uPic-cli-macos.tar.gz"
  version "2.1.2"
  sha256 "ecd970c41e03d3f974b7e1d3a40b5ff11bff064c8975b17f8338b5ccd1473dfe"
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
    assert_match "upic", shell_output("#{bin}/upic --version")
  end
end
