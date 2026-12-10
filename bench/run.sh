#!/bin/sh
# Run the physics-part benchmark (see bench/run.js). Needs macOS's JavaScriptCore.
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT/bench/runs"
exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc "$ROOT/bench/run.js" -- "$ROOT" "$@"
