#!/usr/bin/env bash
# Scoria's natural scatter (D-planet-7): petrified trees, basalt columns, obsidian shards and slag heaps,
# built from primitives and noise in headless Blender (build_scatter.py; nothing downloaded), then
# meshopt-compressed. Writes apps/client/public/assets-dev/scatter/scatter_scoria.glb.
#
#   tools/blender/scoria/build_scatter.sh
#
# Env: BLENDER, KEEP_WORK=1 (keep the temporary folder).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
BLENDER="${BLENDER:-/opt/homebrew/bin/blender}"
WORK="$(mktemp -d /tmp/fl-scatter-build.XXXXXX)"
if [ "${KEEP_WORK:-0}" = "1" ]; then echo "work folder: $WORK"; else trap 'rm -rf "$WORK"' EXIT; fi
(cd "$WORK" && "$BLENDER" -b --disable-autoexec --factory-startup --python-exit-code 1 --python "$HERE/build_scatter.py" -- --out "$WORK") > "$WORK/build.log" 2>&1 \
  || { tail -40 "$WORK/build.log"; exit 1; }
grep -E "^SCATTER|^EXPORTED" "$WORK/build.log"
# Reorder, quantize and meshopt-compress (no simplify: the L1 nodes are already the decimated levels).
(cd "$WORK" && pnpm dlx @gltf-transform/cli@4.5.1 meshopt scatter_scoria_raw.glb scatter.glb --level medium > meshopt.log 2>&1) \
  || { tail -20 "$WORK/meshopt.log"; exit 1; }
mkdir -p "$ROOT/apps/client/public/assets-dev/scatter"
cp "$WORK/scatter.glb" "$ROOT/apps/client/public/assets-dev/scatter/scatter_scoria.glb"
echo "scatter/scatter_scoria.glb $(wc -c < "$ROOT/apps/client/public/assets-dev/scatter/scatter_scoria.glb") bytes"
