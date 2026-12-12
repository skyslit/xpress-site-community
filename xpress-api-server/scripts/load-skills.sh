#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
API_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
SKILLS_DIR="${SKILLS_DIR:-$(CDPATH= cd -- "$API_ROOT/../xpress-templates-skill/skills" && pwd)}"
OUT_DIR="${OUT_DIR:-$API_ROOT/public/skills}"
DEST="$OUT_DIR/archive.tgz"

if [ ! -d "$SKILLS_DIR" ]; then
  echo "error: skills folder not found: $SKILLS_DIR" >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

# Avoid macOS AppleDouble files in archives built on Darwin.
COPYFILE_DISABLE=1 tar -czf "$DEST" \
  --exclude='.DS_Store' \
  --exclude='.git' \
  --exclude='node_modules' \
  -C "$SKILLS_DIR" \
  .

echo "Packed $SKILLS_DIR -> $DEST"
