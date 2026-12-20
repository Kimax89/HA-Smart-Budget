# Fastlåst byggegrundlag og opdateringer (S04)

## Direkte referencer

Alle `uses:` i projektets workflows peger på fulde commit-SHA'er. Versionskommentaren på samme linje hjælper gennemgang og Dependabot. Linterens officielle repository er flyttet fra `frenck/action-addon-linter` til `frenck/action-app-linter`; den fastlåste commit er opløst fra det officielle annoterede `v2`-tag.

Begge Dockerfiles bruger de samme officielle multiarkitektur-indekser, verificeret den 2026-12-20 gennem Docker Hubs registry-API:

| Grundlag                  | Index-digest                                                              |
| ------------------------- | ------------------------------------------------------------------------- |
| `node:24.24.0-alpine3.25` | `sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f` |

Node-indekset indeholder linux/amd64 og linux/arm64. Referencen bevarer versionsnavnet til opdateringsværktøjer; det er digesten, som fastlægger indholdet. CI's Node-version er fastlagt til 24.24.0. `smart_budget/build/toolchain.json` fastlåser også Buildx-version og binærchecksums samt BuildKit- og Dockerfile-frontend-digests.

De tidligere variable `apk upgrade`-kald og BusyBox-kildebygningen er erstattet af 20 arkiverede officielle APK-filer pr. arkitektur i `smart_budget/build/apk`. `lock.json` registrerer versionsnumre, oprindelige HTTPS-downloadadresser, licenser og SHA-256. `SHA256SUMS` kontrolleres før installation. APK verificerer fortsat leverandørens signaturer med grundlagets officielle Alpine-nøgler; der bruges ingen egen byggenøgle eller tilladelse til ubetroede pakker. Pakkeinstallationen kører med `--network=none`, tom repository-fil og `--no-network`. En manglende eller ændret fil giver fejl frem for en erstatningsdownload. BusyBox, busybox-binsh og ssl_client er fortsat de leverandørrettede 1.38.0-r13, nu fra officielle pakker på begge arkitekturer; [S08](S08-RESULTS.md) bevares som historisk dokumentation for den tidligere kildebygning.

`node scripts/check-build-inputs.mjs` afviser flytbare workflowreferencer, Node-intervaller, Docker-grundlag uden digest og forskelle mellem HA/standalone-grundlag. Kontrollen kører før containerjobbene, og regressionstests kontrollerer afvisningsforløbene. Platformindhold og leverandørophav verificeres ved hver opdatering; regex-kontrollen beviser ikke disse egenskaber.

Runtime-testene bruger nu det billede, som Buildx netop byggede og indlæste som `budget-check`, i stedet for en ekstra separat Docker-bygning. Der ændres ikke på slug, mounts, entrypoint, databaseformat eller beregningsregler.

## Opdateringsforslag og gennemgang

`.github/dependabot.yml` konfigurerer ugentlige PR-forslag for GitHub Actions og Docker-grundlag. Konfigurationen træder først i kraft på standardgrenen, og første vellykkede Dependabot-kørsel skal verificeres der. Der er ingen automerge. Nye hovedversioner er også forslag til gennemgang, ikke automatisk godkendte platformsændringer.

Ved hvert forslag:

1. Kontrollér leverandørens repository/registry, release notes, fuld commit/digest og begge arkitekturer. Hold de to Dockerfiles synkroniserede i samme ændring; delvise opdateringer afvises af kontrollen.
2. Opdatér arkiverede pakker eksplicit: hent officielle signerede APK'er til begge arkitekturer, opdatér `lock.json` og `SHA256SUMS` og bevar hele afhængighedssættet. Kør `node scripts/check-apk-inputs.mjs`. CI kontrollerer checksums og nøjagtig filfortegnelse, mens den faktiske offlineinstallation kontrollerer signaturer og afhængigheder. Bevar BusyBox-r13 eller en gennemgået rettet efterfølger; svæk ikke signaturkontrol eller scannerpolitik. Filerne er leverandørdistributioner med licenser angivet i låsen; ved opdatering bevares tilhørende licens- og kildeoplysninger fra Alpine.
3. Kræv grønne sikkerheds-, runtime-, backup- og opgraderingskontroller for den konkrete ændring. Ingen opdatering af database, slug eller `/data` som bivirkning. Se [opdateringsproceduren](UPDATING.md).
4. Frigiv kun efter gennemgang. En bot-PR eller grøn scanning ændrer ikke brugerens installerede container. Gem commit, image-identitet, SBOM, scannerresultater og databevaringsevidens sammen med frigivelsen.

CI-Node, Syft/Grype-versioner, bygge-toolchain og arkiverede APK-pakker gennemgås manuelt ved den ugentlige sikkerhedsopfølgning. Dependabot-konfigurationen opdaterer ikke automatisk disse låse eller Chart.js' vendorede browserfil; se [tredjepartskomponenter](THIRD-PARTY.md). Et eventuelt nyt fund håndteres efter [scanningspolitikken](CONTAINER-SECURITY.md). Fastlåste pakker opdaterer ikke sig selv med nye rettelser; vedligeholderen skal reagere på den ugentlige scanning.

## Reproducerbar byggeprofil og kontrol

Fra projektroden på en Linux-vært med Docker og den fastlåste Buildx-binær:

```sh
node scripts/check-apk-inputs.mjs
node scripts/check-buildx.mjs
bash scripts/check-reproducible-build.sh Dockerfile amd64
bash scripts/check-reproducible-build.sh Dockerfile.standalone amd64
```

Brug `arm64` på ARM64-værten. CI kører alle fire kombinationer på native runners. Scriptet bruger den committede `HEAD`, to separate Git-arkiver, to nye BuildKit-daemoner med tom cache og `--no-cache`. Andet arkiv får bevidst ændrede fil-mtimes, så genbrug af cache eller ens checkouttid ikke kan skjule problemet. Der monteres aldrig et budgetvolumen i denne kontrol.

Begge bygninger bruger samme fastlåste frontend/BuildKit, `SOURCE_DATE_EPOCH=0`, netværksfri RUN-trin samt OCI-eksport med `rewrite-timestamp=true`, gzip og fast komprimeringsadfærd. Alle APK- og kildebytes kommer fra Git. Grundlag og byggeværktøjer hentes fortsat fra registries med digest/versions- og checksumkontrol; disse eksterne objekter skal være tilgængelige eller findes i en betroet lokal cache. Der sker ingen stiltiende substitution, hvis en leverandørfil ikke kan hentes.

Sammenligningen verificerer OCI-blobs, platform, referencer og identisk index, manifest, konfiguration og komprimerede lag. Den sammenligner imageindholdet, ikke rækkefølgen af poster i transport-tarfilen. Resultatet gemmes som `outputs/reproducible/<variant>-<arkitektur>/result.json` og som CI-artifact i 30 dage. Ens navn, versionsnummer eller udpakket filindhold alene er ikke nok til grøn kontrol.

Tidsafhængige build-attestationer indgår ikke i den kanoniske image-digest; den almindelige sikkerhedsworkflow fortsætter med separat SBOM og scanning, og APK-signaturkontrollen bevares. Scannerens sårbarhedsdatabase skal være aktuel og er bevidst ikke frosset som et image-input.

Garantien gælder samme kildecommit, platform og den dokumenterede fastlåste bygge-/eksportprofil. Et andet BuildKit, ændrede lokale kildefiler, en anden eksporttype eller en Supervisor-styret bygning uden denne profil kan give en anden digest. HA's lokale installationsbygning er fortsat understøttet funktionelt og testes for databevaring; der påstås ikke kontrol over Supervisorens egne værktøjsversioner. Appens slug, vedvarende volumen, `/data`, databaseformat og eksisterende snapshots ændres ikke af byggeprofilen.

Kilder: [GitHub om SHA-fastlåsning og opdateringer](https://docs.github.com/en/actions/reference/security/secure-use), [Dependabot-konfiguration](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference), [Docker om digests](https://docs.docker.com/build/building/best-practices/#pin-base-image-versions), [Docker om reproducerbare bygninger](https://docs.docker.com/build/building/reproducible-builds/).
