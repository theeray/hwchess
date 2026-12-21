#!/usr/bin/env bash
set -euo pipefail

# Publish the club site first, then redirect the previous Hosting addresses. Authentication must already
# be available through the Firebase CLI or the Firebase console's Cloud Shell.
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/.." && pwd)"
cd -- "$repo_root"

command -v node >/dev/null || { printf '%s\n' 'Node.js 24.12 or newer is required.' >&2; exit 1; }
command -v npm >/dev/null || { printf '%s\n' 'npm is required.' >&2; exit 1; }
node scripts/check-node.mjs

# Keep uploads reliable in Cloud Shell; callers can opt into more parallel uploads.
export FIREBASE_HOSTING_UPLOAD_CONCURRENCY="${FIREBASE_HOSTING_UPLOAD_CONCURRENCY:-1}"

printf '%s\n' 'Building Headwaters Chess Club for hwchess.web.app…'
npm ci --include=dev
npm run build
npm exec -- firebase deploy --project hwchess-ad447 --only hosting:club --non-interactive
npm exec -- firebase deploy --project hwchess-ad447 --only hosting:legacy --non-interactive
printf '%s\n' 'Published: https://hwchess.web.app'
printf '%s\n' 'Previous Headwaters Hosting addresses now redirect to https://hwchess.web.app'
