#!/usr/bin/env bash
# Optional authoring step; the distributed game never requires EGL or Python.
set -euo pipefail
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
work_dir=$(mktemp -d /tmp/orbita-materials.XXXXXX)
trap 'rm -rf -- "$work_dir"' EXIT
node "$script_dir/browser-sources.cjs"
node "$script_dir/bake-surfaces.cjs" prepare "$work_dir"
bash "$script_dir/gles-render.sh" "$work_dir/input.json" "$work_dir/output.json"
node "$script_dir/bake-surfaces.cjs" write "$work_dir"
