#!/usr/bin/env bash
# scripts/release-write-checksums.sh: write sha256 manifest for release binaries
# and stage versioned installer scripts with their .sha256 sidecars.
#
# Required env: CLI_VERSION (e.g. 0.1.0-rc.1).
# Optional env: DIST_DIR (default cli/dist/bin), DIFYCTL_STAGE_INSTALLERS=1
# (stage versioned installer scripts + .sha256 sidecars next to the manifest).
# Output in DIST_DIR:
#   difyctl-v<CLI_VERSION>-checksums.txt
#   difyctl-v<CLI_VERSION>-<installer> (+ <installer>.sha256) when staging

set -euo pipefail

_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/common.sh
source "${_dir}/lib/common.sh"

naming() { node "${_dir}/release-naming.mjs" "$@"; }

CLI_VERSION="${CLI_VERSION:-$(node -p "require('$(cli::root)/package.json').version")}"
[[ -n "$CLI_VERSION" && "$CLI_VERSION" != "undefined" ]] || die "CLI_VERSION could not be derived from package.json"

cd "${DIST_DIR:-$(cli::root)/dist/bin}"

manifest="$(naming checksums "$CLI_VERSION")"
asset_prefix="$(naming tag-prefix)${CLI_VERSION}-"
installers=(install-cli.sh install.ps1 install-r2.sh install-r2.ps1)
: > "$manifest"

if command -v sha256sum >/dev/null 2>&1; then
    hash_cmd=(sha256sum)
elif command -v shasum >/dev/null 2>&1; then
    hash_cmd=(shasum -a 256)
else
    die "no sha256 hasher found (need sha256sum or shasum)"
fi

# Emit "<sha256>  <file>" in the text-mode format the manifests and sidecars expect.
hash_line() {
    "${hash_cmd[@]}" "$1" | awk '{ name = $NF; sub(/^\*/, "", name); print $1 "  " name }'
}

stage_installers="${DIFYCTL_STAGE_INSTALLERS:-0}"

# Remove any prior staging so rerunning the script does not checksum installers twice.
if [[ "$stage_installers" == "1" ]]; then
    for installer in "${installers[@]}"; do
        rm -f "${asset_prefix}${installer}" "${asset_prefix}${installer}.sha256"
    done
fi

found=0
for bin in "${asset_prefix}"*; do
    [[ -f "$bin" ]] || continue
    [[ "$bin" == "$manifest" ]] && continue
    hash_line "$bin" >> "$manifest"
    found=$((found + 1))
done

[[ "$found" -gt 0 ]] || die "no binaries matching ${asset_prefix}* in dist/bin/"

if [[ "$stage_installers" == "1" ]]; then
    for installer in "${installers[@]}"; do
        staged="${asset_prefix}${installer}"
        cp "${_dir}/${installer}" "$staged"
        hash_line "$staged" >> "$manifest"
        hash_line "$staged" > "${staged}.sha256"
    done
    log::info "wrote ${manifest} (${found} binaries + ${#installers[@]} installer scripts)"
else
    log::info "wrote ${manifest} (${found} entries)"
fi
