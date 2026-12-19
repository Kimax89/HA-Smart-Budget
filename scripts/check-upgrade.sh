#!/usr/bin/env bash
set -euo pipefail
baseline=${UPGRADE_BASELINE:-$(tr -d '\r\n' < scripts/upgrade-baseline.txt)}
legacy_directory=$(mktemp -d)
container=budget-upgrade
volume=budget-upgrade
trap 'docker logs "$container" 2>/dev/null || true; docker rm -f "$container" >/dev/null 2>&1 || true; docker volume rm "$volume" >/dev/null 2>&1 || true' EXIT
git archive "$baseline" smart_budget | tar -x -C "$legacy_directory"
docker build -t budget-upgrade-old "$legacy_directory/smart_budget"
docker build -t budget-upgrade-new smart_budget
docker volume create "$volume"
docker run --rm -i --entrypoint node -e UPGRADE_PHASE=seed -v "$volume:/data" budget-upgrade-old --input-type=module < scripts/verify-upgrade-data.mjs
start_container() {
    # Ingress itself is tested separately; use localhost to check persisted HTTP data.
    docker run -d --init --name "$container" -e INGRESS_ONLY=false -p 127.0.0.1:8098:8099 -v "$volume:/data" budget-upgrade-new
}
check_data() {
    for attempt in $(seq 1 30); do
        if curl --fail --silent http://127.0.0.1:8098/api/health; then break; fi
        sleep 1
    done
    curl --fail --silent http://127.0.0.1:8098/api/health
    docker exec -i "$container" node --input-type=module < scripts/verify-upgrade-data.mjs
}
start_container
check_data
docker restart "$container"
check_data
docker rm -f "$container"
start_container
check_data
