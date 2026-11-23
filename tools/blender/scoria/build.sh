#!/usr/bin/env bash
# Scoria's Anvil Rest (D-planet-1): rebuild its prefabs, layer strips and layout from primitives (nothing
# downloaded, no third-party file read). Writes apps/client/public/assets-dev/outposts/scoria/* and
# packages/shared/src/content/scoriaOutpost.ts.
#
#   tools/blender/scoria/build.sh
#
# Env: BLENDER, KEEP_WORK=1 (keep the temporary folder).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BLENDER="${BLENDER:-/opt/homebrew/bin/blender}"
WORK="$(mktemp -d /tmp/fl-anvil-build.XXXXXX)"
if [ "${KEEP_WORK:-0}" = "1" ]; then echo "work folder: $WORK"; else trap 'rm -rf "$WORK"' EXIT; fi
(cd "$WORK" && "$BLENDER" -b --disable-autoexec --factory-startup --python-exit-code 1 --python "$HERE/build_anvil.py" -- --out "$WORK") > "$WORK/build.log" 2>&1 \
  || { tail -40 "$WORK/build.log"; exit 1; }
grep -E "^PREFAB|^EXPORTED" "$WORK/build.log"
# The strips are WebP from Blender; the GLB as Blender wrote it (small: plain primitives).
cp "$WORK/scoria_raw.glb" "$WORK/scoria.glb"
(cd "$ROOT" && node "$HERE/gen_anvil.mts" "$WORK")
