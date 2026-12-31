#!/bin/bash
# Builds the chat's app into scheduler/chat-app/, which is committed: the box
# has no Flutter and builds nothing. Run on a Mac or Linux with fvm and Node:
#   bash phone/build.sh
set -euo pipefail
cd "$(dirname "$0")"
flutter() { fvm flutter --suppress-analytics "$@"; }
flutter pub get --enforce-lockfile
rm -rf build/web
flutter build web --release --no-pub --no-web-resources-cdn --no-wasm-dry-run --no-source-maps
node gather.js "$(cd "$(dirname "$(fvm exec which flutter | tail -1)")/.." && pwd)"
