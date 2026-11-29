#!/usr/bin/env bash
# 由 build/icon.png 生成 build/icon.icns（macOS 自带 sips / iconutil）
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=build/icon.png
SET=build/icon.iconset

if [ ! -f "$SRC" ]; then
  echo "missing $SRC, run: npm run icon" >&2
  exit 1
fi

rm -rf "$SET"
mkdir -p "$SET"

make() { sips -z "$1" "$1" "$SRC" --out "$SET/$2" >/dev/null; }

make 16   icon_16x16.png
make 32   icon_16x16@2x.png
make 32   icon_32x32.png
make 64   icon_32x32@2x.png
make 128  icon_128x128.png
make 256  icon_128x128@2x.png
make 256  icon_256x256.png
make 512  icon_256x256@2x.png
make 512  icon_512x512.png
make 1024 icon_512x512@2x.png

iconutil -c icns "$SET" -o build/icon.icns
echo "wrote build/icon.icns"
