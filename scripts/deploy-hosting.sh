#!/usr/bin/env bash
set -euo pipefail

# Publish only the existing Headwaters Hosting site. Authentication must already
# be available through the Firebase CLI or the Firebase console's Cloud Shell.
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/.." && pwd)"
cd -- "$repo_root"

command -v node >/dev/null || { printf '%s\n' 'Node.js 22 is required.' >&2; exit 1; }
command -v npm >/dev/null || { printf '%s\n' 'npm is required.' >&2; exit 1; }

printf '%s\n' 'Building Headwaters Chess Club for hwchess-ad447.web.app…'
npm ci
npm run build
npx -y firebase-tools@latest deploy --project hwchess-ad447 --only hosting --non-interactive
printf '%s\n' 'Published: https://hwchess-ad447.web.app'
