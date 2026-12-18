#!/usr/bin/env bash
# Source from each independent CI job before running node, npm or npx.
# Install the project's locked runtime beside the agent's other tools.
shilling_node_bin() (
    set -euo pipefail
    root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
    case "$(uname -s)" in
        Darwin) os=darwin ;;
        Linux) os=linux ;;
        *) echo "Unsupported Node.js platform" >&2; exit 1 ;;
    esac
    case "$(uname -m)" in
        arm64|aarch64) arch=arm64 ;;
        x86_64) arch=x64 ;;
        *) echo "Unsupported Node.js architecture" >&2; exit 1 ;;
    esac
    version=$(awk -F'"' '/^node = / {print $2}' "$root/mise.toml")
    name="node-v$version-$os-$arch"
    url="https://nodejs.org/dist/v$version/$name.tar.gz"
    checksum=$(awk -F'"' -v url="$url" '
        /^\[/ { hash="" }
        /^checksum = / { hash=$2 }
        /^url = / && $2 == url { print hash }
    ' "$root/mise.lock")
    [[ "$checksum" =~ ^sha256:[0-9a-f]{64}$ ]] || { echo "Missing locked checksum for $name" >&2; exit 1; }

    tools="${SHILLING_NODE_HOME:-$HOME/.local/share/shilling}"
    if [ ! -d "$tools/$name" ]; then
        mkdir -p "$tools"
        scratch=$(mktemp -d "$tools/.node.XXXXXXXX")
        trap 'rm -rf "$scratch"' EXIT
        curl -fsSL --retry 3 "$url" -o "$scratch/node.tar.gz"
        if command -v sha256sum >/dev/null; then
            actual=$(sha256sum "$scratch/node.tar.gz")
        else
            actual=$(shasum -a 256 "$scratch/node.tar.gz")
        fi
        [ "sha256:${actual%% *}" = "$checksum" ] || { echo "Node.js checksum mismatch" >&2; exit 1; }
        tar -xzf "$scratch/node.tar.gz" -C "$scratch"
        mv "$scratch/$name" "$tools/"
    fi
    [ "$("$tools/$name/bin/node" -v)" = "v$version" ] || { echo "Unexpected Node.js version in $tools/$name" >&2; exit 1; }
    printf '%s\n' "$tools/$name/bin"
)

# Keep the Mac agent's maintained Node 24 when it meets the same gate.
if [ "$(uname -s)" = Darwin ] && [ -x "$HOME/opt/node24/bin/node" ] &&
    "$HOME/opt/node24/bin/node" "$(dirname "${BASH_SOURCE[0]}")/check-node-version.cjs" >/dev/null 2>&1; then
    node_bin="$HOME/opt/node24/bin"
else
    node_bin=$(shilling_node_bin)
fi
export PATH="$node_bin:$PATH"
node "$(dirname "${BASH_SOURCE[0]}")/check-node-version.cjs"
