#!/usr/bin/env bash
# Sync integrations/obsidian from uPic-Integrations into the standalone
# gee1k/obsidian-upic distribution repo required by community.obsidian.md
# (manifest.json at repo root + bare semver GitHub Release tag).
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MONOREPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SRC_DIR="$MONOREPO_ROOT/integrations/obsidian"
DEST_DIR="${1:-$(cd "$MONOREPO_ROOT/.." && pwd)/obsidian-upic}"

if [[ ! -d "$DEST_DIR/.git" ]]; then
  echo "Target git repo not found at $DEST_DIR" >&2
  exit 1
fi

# Build & test first
(cd "$SRC_DIR" && npm test && npm run build)

# Sync clean source + metadata files to root of obsidian-upic
rsync -a --delete \
  --exclude '.git' \
  --exclude '.github' \
  --exclude 'node_modules' \
  --exclude 'dist' \
  --exclude 'main.js' \
  --exclude 'data.json' \
  --exclude '*.zip' \
  "$SRC_DIR/" "$DEST_DIR/"

cp "$MONOREPO_ROOT/LICENSE" "$DEST_DIR/LICENSE"
cat > "$DEST_DIR/.gitignore" <<'EOF'
.DS_Store
node_modules/
dist/
main.js
data.json
*.zip
EOF

echo "Synced $SRC_DIR -> $DEST_DIR"
