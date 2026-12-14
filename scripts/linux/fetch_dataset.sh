#!/usr/bin/env bash
# Downloads the KateLabs channel dataset https://huggingface.co/datasets/tripolskypetr/katelabs-signals into ./assets:
#   signals.jsonl    5,330 entry and exit events of the channel, 31 Mar 2025 .. 13 Dec 2026, read by classes/KatelabsChannel.ts
#   katelabs.jsonl   the 2,550 posts the events were derived from, reference only
#
# Usage:
#   ./scripts/linux/fetch_dataset.sh
#
# Environment:
#   FORCE=1     re-download even if the files already exist
#
# Requires: curl or wget

set -euo pipefail

BASE_URL="https://huggingface.co/datasets/tripolskypetr/katelabs-signals/resolve/main"
FILES=(
  "signals.jsonl"
  "katelabs.jsonl"
)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ASSETS_DIR="$ROOT_DIR/assets"

mkdir -p "$ASSETS_DIR"

cleanup() { rm -f "$ASSETS_DIR"/*.part; }
trap cleanup EXIT

download() {
  local url="$1" out="$2" part="$2.part"
  echo "Downloading $url"
  if command -v curl >/dev/null 2>&1; then
    curl -fL --retry 3 --retry-delay 2 --progress-bar -o "$part" "$url"
  elif command -v wget >/dev/null 2>&1; then
    wget -O "$part" "$url"
  else
    echo "Error: neither curl nor wget is installed." >&2
    exit 1
  fi
  if [[ ! -s "$part" ]]; then
    echo "Error: downloaded file is empty." >&2
    exit 1
  fi
  mv -f "$part" "$out"
  echo "Done: $out ($(du -h "$out" | cut -f1))"
}

for name in "${FILES[@]}"; do
  out="$ASSETS_DIR/$name"
  if [[ -s "$out" && -z "${FORCE:-}" ]]; then
    echo "$out already exists, skipping. Set FORCE=1 to re-download."
    continue
  fi
  download "$BASE_URL/$name" "$out"
done
