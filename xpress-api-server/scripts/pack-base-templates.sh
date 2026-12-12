#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
API_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
TEMPLATES_DIR="${TEMPLATES_DIR:-$(CDPATH= cd -- "$API_ROOT/../xpress-renderer/templates" && pwd)}"
OUT_DIR="${OUT_DIR:-$API_ROOT/public/template-resources}"

mkdir -p "$OUT_DIR"

pack_template() {
  name=$1
  src="$TEMPLATES_DIR/$name"
  dest="$OUT_DIR/$name.tgz"

  if [ ! -d "$src" ]; then
    echo "error: template folder not found: $src" >&2
    exit 1
  fi

  # Avoid macOS AppleDouble files in archives built on Darwin.
  COPYFILE_DISABLE=1 tar -czf "$dest" \
    --exclude='.DS_Store' \
    --exclude='.git' \
    --exclude='node_modules' \
    -C "$src" \
    .

  echo "Packed $src -> $dest"
}

pack_template default
pack_template dark
