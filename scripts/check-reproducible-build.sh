#!/usr/bin/env bash
set -euo pipefail
variant=${1:?Dockerfile required}
arch=${2:?architecture required}
[[ "$variant" == Dockerfile || "$variant" == Dockerfile.standalone ]]
[[ "$arch" == amd64 || "$arch" == arm64 ]]
root=$(pwd)
result="$root/outputs/reproducible/$variant-$arch"
mkdir -p "$result"
work=$(mktemp -d)
prefix="budget-repro-$(basename "$work" | tr '[:upper:]' '[:lower:]' | tr '.' '-')"
cleanup() {
  docker buildx rm "$prefix-a" "$prefix-b" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
builder=$(node -p "require('./smart_budget/build/toolchain.json').buildkit")
epoch=$(node -p "require('./smart_budget/build/toolchain.json').sourceDateEpoch")
for attempt in a b; do
  mkdir "$work/$attempt"
  git archive HEAD smart_budget | tar -x -C "$work/$attempt"
  # A separate daemon, context and empty cache for each build.
  docker buildx create --name "$prefix-$attempt" --driver docker-container --driver-opt "image=$builder" --bootstrap
  if [[ "$attempt" == b ]]; then
    find "$work/$attempt/smart_budget" -type f -exec touch -m -d '@1800000000' {} +
  fi
  docker buildx build --builder "$prefix-$attempt" --platform "linux/$arch" \
    --no-cache --network=none --provenance=false --sbom=false \
    --build-arg "SOURCE_DATE_EPOCH=$epoch" --tag budget-repro:check \
    --output "type=oci,dest=$work/$attempt.tar,rewrite-timestamp=true,compression=gzip,force-compression=true" \
    --file "$work/$attempt/smart_budget/$variant" "$work/$attempt/smart_budget"
  mkdir "$work/$attempt-oci"
  tar -xf "$work/$attempt.tar" -C "$work/$attempt-oci"
done
node scripts/compare-oci-builds.mjs "$work/a-oci" "$work/b-oci" "$result/result.json" "$arch"
