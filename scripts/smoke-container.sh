#!/usr/bin/env bash
set -euo pipefail

variant="${1:?Pass Dockerfile or Dockerfile.standalone}"
container=budget-ci
volume=budget-ci
trap 'docker rm -f budget-supervisor >/dev/null 2>&1 || true; docker logs "$container"; docker rm -f "$container" >/dev/null; docker volume rm "$volume" >/dev/null; docker network rm budget-ci >/dev/null 2>&1 || true' EXIT
docker volume create "$volume"

# Reproduce data created by the previous root-running image, then verify upgrade.
seed_user=node
if [[ "$variant" == Dockerfile ]]; then seed_user=root; fi
docker run --rm --user "$seed_user" --entrypoint node -v "$volume:/data" budget-check --input-type=module -e "
import {BudgetStore} from './src/store.js';
const store = new BudgetStore('/data/budget.sqlite');
const month = store.get('2030-01');
store.save('2030-01', {people:[{id:'test',name:'Testperson',income:100,allocation:'auto',value:0}],accounts:[],items:[]}, month.revision);
store.close();"

if [[ "$variant" == Dockerfile ]]; then
    docker network create --subnet 172.30.32.0/24 budget-ci
    docker run -d --name budget-supervisor --network budget-ci --ip 172.30.32.5 --network-alias supervisor --entrypoint node budget-check -e "require('http').createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({result:'ok',data:{version:'2026.10.4'}}))}).listen(80,'0.0.0.0')"
    docker run -d --init -e SUPERVISOR_TOKEN=ci-test-token --name "$container" --network budget-ci --ip 172.30.32.3 -v "$volume:/data" budget-check
    request() {
        docker run --rm --network budget-ci --ip 172.30.32.2 --entrypoint node budget-check -e "fetch('http://budget-ci:8099/$1').then(async r=>{if(!r.ok)process.exit(1);console.log(await r.text())}).catch(()=>process.exit(1))"
    }
else
    docker run -d --init --name "$container" -p 127.0.0.1:8099:8099 -v "$volume:/data" budget-check
    request() { curl --fail --silent "http://127.0.0.1:8099/$1"; }
fi

wait_for_server() {
    for attempt in $(seq 1 30); do
        if request api/health; then return; fi
        sleep 1
    done
    return 1
}
wait_for_server
request api/months/2030-01 | grep Testperson
if [[ "$variant" == Dockerfile ]]; then
    docker exec "$container" node --input-type=module -e "import {writeFileSync,chmodSync} from 'node:fs'; writeFileSync('/data/options.json', JSON.stringify({ingress_access:'admins'})); chmodSync('/data/options.json', 0o600);"
    docker restart "$container"
    docker run --rm -i --network budget-ci --ip 172.30.32.2 --entrypoint node budget-check --input-type=module < scripts/check-ingress-policy.mjs
    docker exec "$container" node --input-type=module -e "import {writeFileSync} from 'node:fs'; writeFileSync('/data/options.json', JSON.stringify({ingress_access:'all',admins_edit:true}));"
    docker restart "$container"
    docker run --rm -i --network budget-ci --ip 172.30.32.2 -e POLICY=admins_edit --entrypoint node budget-check --input-type=module < scripts/check-ingress-policy.mjs
    docker exec "$container" node --input-type=module -e "import {writeFileSync} from 'node:fs'; writeFileSync('/data/options.json', JSON.stringify({ingress_access:'all',admins_edit:false}));"
    docker restart "$container"
    wait_for_server
fi
for module in app budget model validation payments; do request "$module.js" >/dev/null; done
# The init process can be root; the application process must not be.
docker exec -i "$container" node --input-type=module < scripts/check-service-user.mjs
if [[ "$variant" == Dockerfile ]]; then
    docker run --rm -i --network budget-ci --ip 172.30.32.2 -e BACKUP_BASE=http://budget-ci:8099 --entrypoint node budget-check --input-type=module < scripts/check-backup-container.mjs
    docker run --rm -i --network budget-ci --ip 172.30.32.2 -e HISTORY_BASE=http://budget-ci:8099 --entrypoint node budget-check --input-type=module < scripts/check-history-container.mjs
else
    docker exec -i "$container" node --input-type=module < scripts/check-backup-container.mjs
    docker exec -i "$container" node --input-type=module < scripts/check-history-container.mjs
fi
if [[ "$variant" == Dockerfile ]]; then
    docker run --rm --network budget-ci --ip 172.30.32.4 --entrypoint node budget-check -e "fetch('http://budget-ci:8099/').then(r=>process.exit(r.status===403?0:1))"
fi
docker restart "$container"
wait_for_server
request api/months/2030-01 | grep Testperson
