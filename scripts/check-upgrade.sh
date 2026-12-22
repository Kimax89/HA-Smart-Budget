#!/usr/bin/env bash
set -euo pipefail
baseline=${UPGRADE_BASELINE:-$(tr -d '\r\n' < scripts/upgrade-baseline.txt)}
legacy_directory=$(mktemp -d)
suffix=$(basename "$legacy_directory" | tr '[:upper:]' '[:lower:]' | tr '.' '-')
container=budget-upgrade-$suffix
volume=budget-upgrade-$suffix
old_image=budget-upgrade-old-$suffix
new_image=budget-upgrade-new-$suffix
trap 'docker logs "$container" 2>/dev/null || true; docker rm -f "$container" >/dev/null 2>&1 || true; docker volume rm "$volume" >/dev/null 2>&1 || true; rm -rf "$legacy_directory"' EXIT
git archive "$baseline" smart_budget | tar -x -C "$legacy_directory"
docker build -t "$old_image" "$legacy_directory/smart_budget"
docker build -t "$new_image" smart_budget
docker volume create "$volume"
docker run --rm -i --entrypoint node -e UPGRADE_PHASE=seed -v "$volume:/data" "$old_image" --input-type=module < scripts/verify-upgrade-data.mjs
start_container() {
    # Ingress itself is tested separately; use localhost to check persisted HTTP data.
    docker run -d --init --name "$container" -e INGRESS_ONLY=false -p 127.0.0.1:8098:8099 -v "$volume:/data" "$new_image"
}
check_data() {
    local phase=$1
    for attempt in $(seq 1 30); do
        if curl --fail --silent http://127.0.0.1:8098/api/health; then break; fi
        sleep 1
    done
    curl --fail --silent http://127.0.0.1:8098/api/health
    docker exec -i -e UPGRADE_CHECK_PHASE="$phase" "$container" node --input-type=module < scripts/verify-upgrade-data.mjs
    mkdir -p "outputs/upgrade/$baseline"
    docker exec "$container" cat /data/upgrade-result.json > "outputs/upgrade/$baseline/$phase.json"
}
start_container
check_data upgrade
docker restart "$container"
check_data restart
docker rm -f "$container"
start_container
check_data replacement
