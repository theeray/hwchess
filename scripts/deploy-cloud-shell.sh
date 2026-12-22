#!/usr/bin/env bash
set -euo pipefail
umask 077

# Run with existing Cloud Shell credentials. Keep Node, npm's cache, and the
# checkout on the temporary VM disk instead of the limited persistent HOME.
readonly hwchess_node_version=v24.24.0
hwchess_publish_dir="$(mktemp -d /tmp/hwchess-publish.XXXXXX)"
cd -- "$hwchess_publish_dir"

case "$(uname -m)" in
  x86_64) hwchess_arch=x64 ;;
  aarch64|arm64) hwchess_arch=arm64 ;;
  *) printf '%s\n' 'Unsupported machine architecture.' >&2; exit 1 ;;
esac

hwchess_archive="node-${hwchess_node_version}-linux-${hwchess_arch}.tar.xz"
hwchess_download_url="https://nodejs.org/dist/${hwchess_node_version}"
printf '%s\n' "Preparing Node.js ${hwchess_node_version} in temporary storage…"
curl -fsSL --retry 3 "$hwchess_download_url/SHASUMS256.txt" -o SHASUMS256.txt
curl -fsSL --retry 3 "$hwchess_download_url/$hwchess_archive" -o "$hwchess_archive"
awk -v archive="$hwchess_archive" '
  $2 == archive { print; matches++ }
  END { if (matches != 1) exit 1 }
' SHASUMS256.txt > node.sha256
sha256sum --check --strict node.sha256
mkdir node
tar -xJf "$hwchess_archive" -C node --strip-components=1

# These exports apply only to this helper process and its children. Existing
# credentials, npm configuration, installed tools, and source work stay intact.
export PATH="$hwchess_publish_dir/node/bin:$PATH"
export npm_config_cache="$hwchess_publish_dir/npm-cache"
node --version

git clone --depth 1 --branch main https://github.com/theeray/hwchess.git site
cd -- site
node scripts/check-node.mjs
npm ci --include=dev

printf '%s\n' 'Checking Hosting access for hwchess-ad447…'
npm exec -- firebase hosting:sites:list --project hwchess-ad447
printf '%s\n' 'Building and publishing only hwchess.web.app…'
FIREBASE_HOSTING_UPLOAD_CONCURRENCY=1 npm run deploy:public
