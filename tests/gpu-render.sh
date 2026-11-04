#!/usr/bin/env bash
# Optional system-GLES validation, independent of the game's runtime.
set -euo pipefail
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
render_dir=${1:-/tmp/orbita-renders}
work_dir=$(mktemp -d /tmp/orbita-gpu.XXXXXX)
trap 'rm -rf -- "$work_dir"' EXIT
node "$script_dir/gpu-render.cjs" prepare "$work_dir"
bash "$script_dir/../tools/gles-render.sh" "$work_dir/input.json" "$work_dir/output.json"
node "$script_dir/gpu-render.cjs" check "$work_dir" "$render_dir"
