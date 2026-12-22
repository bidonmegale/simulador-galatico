#!/usr/bin/env bash
# Optional system EGL/GLES renderer; no runtime dependency for the game.
set -euo pipefail
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
exec python3 "$script_dir/gles-render.py" "$@"
