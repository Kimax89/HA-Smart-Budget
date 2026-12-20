# Fastlåst byggegrundlag og opdateringer (S04)

## Direkte referencer

Alle `uses:` i projektets workflows peger på fulde commit-SHA'er. Versionskommentaren på samme linje hjælper gennemgang og Dependabot. Linterens officielle repository er flyttet fra `frenck/action-addon-linter` til `frenck/action-app-linter`; den fastlåste commit er opløst fra det officielle annoterede `v2`-tag.

Begge Dockerfiles bruger de samme officielle multiarkitektur-indekser, verificeret den 2026-12-20 gennem Docker Hubs registry-API:

| Grundlag                  | Index-digest                                                              |
| ------------------------- | ------------------------------------------------------------------------- |
| `alpine:3.25`             | `sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e` |
| `node:24.24.0-alpine3.25` | `sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f` |

Begge indekser indeholder linux/amd64 og linux/arm64. Referencen bevarer versionsnavnet til opdateringsværktøjer; det er digesten, som fastlægger indholdet. BusyBox-kildeopskriften forbliver fastlåst til aports-commit `69dc1c05312f1ceb9859b3fbd2775adeb0a8f112`. Se [S08](S08-RESULTS.md) for leverandørrettelser og oprindelse. CI's Node-version er fastlagt til 24.24.0.

`node scripts/check-build-inputs.mjs` afviser flytbare workflowreferencer, Node-intervaller, Docker-grundlag uden digest og forskelle mellem HA/standalone-grundlag. Kontrollen kører før containerjobbene, og regressionstests kontrollerer afvisningsforløbene. Platformindhold og leverandørophav verificeres ved hver opdatering; regex-kontrollen beviser ikke disse egenskaber.

Runtime-testene bruger nu det billede, som Buildx netop byggede og indlæste som `budget-check`, i stedet for en ekstra separat Docker-bygning. Der ændres ikke på slug, mounts, entrypoint, databaseformat eller beregningsregler.

## Opdateringsforslag og gennemgang

`.github/dependabot.yml` konfigurerer ugentlige PR-forslag for GitHub Actions og Docker-grundlag. Konfigurationen træder først i kraft på standardgrenen, og første vellykkede Dependabot-kørsel skal verificeres der. Der er ingen automerge. Nye hovedversioner er også forslag til gennemgang, ikke automatisk godkendte platformsændringer.

Ved hvert forslag:

1. Kontrollér leverandørens repository/registry, release notes, fuld commit/digest og begge arkitekturer. Hold de to Dockerfiles synkroniserede i samme ændring; delvise opdateringer afvises af kontrollen.
2. Bevar eksisterende runtime- og sikkerhedsrettelser, herunder BusyBox-r13, indtil en gennemgået leverandøropdatering erstatter dem. Fjern ikke patches alene for at få en bygning grøn.
3. Kræv grønne sikkerheds-, runtime-, backup- og opgraderingskontroller for den konkrete ændring. Ingen opdatering af database, slug eller `/data` som bivirkning. Se [opdateringsproceduren](UPDATING.md).
4. Frigiv kun efter gennemgang. En bot-PR eller grøn scanning ændrer ikke brugerens installerede container. Gem commit, image-identitet, SBOM, scannerresultater og databevaringsevidens sammen med frigivelsen.

CI-Node, Syft/Grype-versioner, BusyBox-opskriften og APK-pakker gennemgås manuelt ved den ugentlige sikkerhedsopfølgning. Dependabot-konfigurationen opdaterer ikke automatisk disse værktøjsfelter eller Chart.js' vendorede browserfil; se [tredjepartskomponenter](THIRD-PARTY.md). Et eventuelt nyt fund håndteres efter [scanningspolitikken](CONTAINER-SECURITY.md).

## Grænse for reproducerbarhed

Fastlåsningen gør de direkte GitHub Actions og containergrundlag entydige. Den gør ikke hele bygningen byte-identisk. `apk add`/`apk upgrade` henter fortsat signerede pakker fra Alpines repositories; leverandør-actions kan hente egne værktøjer, og runner, tidsstempler og den midlertidige BusyBox-byggenøgle kan variere. Separate sikkerheds- og opgraderingsjobs bygger derfor ikke nødvendigvis samme binære billede, selv med samme kildecommit. SBOM og image-identitet dokumenterer den konkrete bygning.

Fuld reproducerbarhed kræver yderligere låsning/arkivering af transitive pakker, værktøjer og byggeoutput. Dette er fortsat en åben del af S04's brede acceptkriterium. Den eksisterende hentning af distributionsrettelser og validering af pakkesignaturer bevares; ingen scannergrænser eller sikkerhedskontroller svækkes for at opnå en reproducerbarhedspåstand.

Kilder: [GitHub om SHA-fastlåsning og opdateringer](https://docs.github.com/en/actions/reference/security/secure-use), [Dependabot-konfiguration](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference), [Docker om digests](https://docs.docker.com/build/building/best-practices/#pin-base-image-versions), [Docker om reproducerbare bygninger](https://docs.docker.com/build/building/reproducible-builds/).
