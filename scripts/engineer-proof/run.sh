#!/bin/bash
# Run from a checkout with hydrated art, npm dependencies and ffmpeg.
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
world="${1:?Supply a local copy of the published game layout and records}"
out="${2:-.qa/pair}"
if [ -e "$out" ];then echo "Use a new output directory" >&2;exit 1;fi
mkdir -p "$out/alt"
ln -s ../hunter "$out/alt/hunter"
node "$root/capture-pair.mjs" record hunter "$out" "$world"
node "$root/capture-pair.mjs" record engineer "$out" "$world"
node "$root/capture-pair.mjs" record engineer "$out/alt" "$world" alternate
for path in "$out" "$out/alt";do
 node "$root/check.cjs" "$path"
 node "$root/compose-pair.mjs" "$path"
done
node "$root/contact.cjs" "$out"
