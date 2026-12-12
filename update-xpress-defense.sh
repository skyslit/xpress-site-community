#!/usr/bin/env bash
set -euo pipefail

# Updates @skyslit/xpress-defense across all workspace package.json files.
# Lockfiles always resolve it from the public npm registry, whatever .npmrc says.
# Usage: ./update-xpress-defense.sh [--install | --no-install] <version>
# Example: ./update-xpress-defense.sh 0.0.53
# Example: ./update-xpress-defense.sh --install 0.0.53
# Example: ./update-xpress-defense.sh --no-install 0.0.53

PACKAGE="@skyslit/xpress-defense"
PUBLIC_REGISTRY="https://registry.npmjs.org/"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  echo "Usage: $(basename "$0") [--install | --no-install] <version>"
  echo "Example: $(basename "$0") 0.0.53"
  echo "Example: $(basename "$0") --install 0.0.53"
  echo "Example: $(basename "$0") --no-install 0.0.53"
  exit 1
}

NO_INSTALL=0
DO_INSTALL=0
VERSION=""

for arg in "$@"; do
  case "$arg" in
    --install)
      DO_INSTALL=1
      ;;
    --no-install)
      NO_INSTALL=1
      ;;
    -h|--help)
      usage
      ;;
    *)
      if [[ -n "$VERSION" ]]; then
        echo "Error: unexpected argument: $arg"
        usage
      fi
      VERSION="$arg"
      ;;
  esac
done

if [[ -z "$VERSION" ]]; then
  usage
fi

if [[ "$NO_INSTALL" -eq 1 && "$DO_INSTALL" -eq 1 ]]; then
  echo "Error: pass only one of --install or --no-install"
  usage
fi

if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?(\+[a-zA-Z0-9.]+)?$ ]]; then
  echo "Error: version must look like semver (e.g. 0.0.53)"
  exit 1
fi

NEW_RANGE="^${VERSION}"

# npm install flags per package (basename), e.g. langchain / Next peer conflicts
LEGACY_PEER_DEPS_DIRS=(
  xpress-ai
  xpress-worker
)

needs_legacy_peer_deps() {
  local dir="$1"
  local rel="${dir#"${ROOT_DIR}/"}"
  local base="${rel##*/}"
  local name
  for name in "${LEGACY_PEER_DEPS_DIRS[@]}"; do
    if [[ "$rel" == "$name" || "$base" == "$name" ]]; then
      return 0
    fi
  done
  local f
  for f in "${dir}/Dockerfile" "${dir}/dockerfile"; do
    if [[ -f "$f" ]] && grep -qF -- '--legacy-peer-deps' "$f"; then
      return 0
    fi
  done
  return 1
}

update_package_json() {
  local pkg_file="$1"
  node - "$pkg_file" "$PACKAGE" "$NEW_RANGE" <<'NODE'
const fs = require("fs");
const [file, pkgName, newRange] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
const sections = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
];
let changed = false;
for (const section of sections) {
  if (pkg[section]?.[pkgName] !== undefined) {
    pkg[section][pkgName] = newRange;
    changed = true;
  }
}
if (!changed) process.exit(2);
fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
NODE
}

# npm keeps a locked tarball URL when the version still matches, so drop an
# entry locked to another registry to make npm resolve it again.
drop_foreign_lock_entry() {
  local lock_file="$1"
  [[ -f "$lock_file" ]] || return 0
  node - "$lock_file" "$PACKAGE" "$PUBLIC_REGISTRY" <<'NODE'
const fs = require("fs");
const [file, pkgName, registry] = process.argv.slice(2);
const lock = JSON.parse(fs.readFileSync(file, "utf8"));
const key = `node_modules/${pkgName}`;
if (lock.packages?.[key]?.resolved?.startsWith(registry)) process.exit(0);
for (const path of Object.keys(lock.packages ?? {})) {
  if (path === key || path.startsWith(`${key}/`)) delete lock.packages[path];
}
fs.writeFileSync(file, JSON.stringify(lock, null, 2) + "\n");
NODE
}

check_lock_entry() {
  local lock_file="$1"
  node - "$lock_file" "$PACKAGE" "$PUBLIC_REGISTRY" <<'NODE'
const [file, pkgName, registry] = process.argv.slice(2);
const entry = require(file).packages[`node_modules/${pkgName}`];
if (!entry?.resolved?.startsWith(registry)) {
  console.error(`Error: ${file} does not resolve ${pkgName} from ${registry}`);
  process.exit(1);
}
NODE
}

echo "Updating ${PACKAGE} to ${NEW_RANGE} in package.json files under ${ROOT_DIR}"
echo

UPDATED_DIRS=()

while IFS= read -r -d '' pkg_file; do
  if ! grep -q "\"${PACKAGE}\":" "$pkg_file"; then
    continue
  fi
  if ! update_package_json "$pkg_file"; then
    continue
  fi
  dir="$(dirname "$pkg_file")"
  UPDATED_DIRS+=("$dir")
  rel="${pkg_file#"${ROOT_DIR}/"}"
  echo "  updated ${rel}"
done < <(
  find "$ROOT_DIR" -name package.json \
    -not -path "*/node_modules/*" \
    -not -path "*/.next/*" \
    -not -path "*/dist/*" \
    -not -path "*/build/*" \
    -print0
)

if [[ ${#UPDATED_DIRS[@]} -eq 0 ]]; then
  echo "No package.json files declare ${PACKAGE} as a dependency."
  exit 0
fi

echo
echo "Updated ${#UPDATED_DIRS[@]} package(s)."
echo

run_npm_installs() {
  local package_lock_only="$1"
  local dir rel
  local -a npm_flags
  for dir in "${UPDATED_DIRS[@]}"; do
    rel="${dir#"${ROOT_DIR}/"}"
    npm_flags=("--@skyslit:registry=${PUBLIC_REGISTRY}")
    if [[ "$package_lock_only" -eq 1 ]]; then
      npm_flags+=(--package-lock-only)
    fi
    if needs_legacy_peer_deps "$dir"; then
      npm_flags+=(--legacy-peer-deps)
    fi
    drop_foreign_lock_entry "${dir}/package-lock.json"
    echo "→ npm install ${npm_flags[*]} in ${rel}"
    (cd "$dir" && npm install "${npm_flags[@]}")
    check_lock_entry "${dir}/package-lock.json"
  done
  echo
  echo "Done."
}

if [[ "$NO_INSTALL" -eq 1 ]]; then
  echo "Skipped npm install."
  exit 0
fi

if [[ "$DO_INSTALL" -eq 1 ]]; then
  run_npm_installs 1
  exit 0
fi

read -r -p "Run npm install in all updated packages? [y/N] " RUN_INSTALL
case "${RUN_INSTALL:-}" in
  y|Y|yes|YES)
    run_npm_installs 0
    ;;
  *)
    echo "Skipped npm install. Run manually in each package if needed."
    ;;
esac
