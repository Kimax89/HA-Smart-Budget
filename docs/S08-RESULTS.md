# S08 – afhjælpning af containerfund

## Status

**Afsluttet i frigivelse 0.2.16 til main via PR #1.** Alle fire scanninger, alle fire native runtime-kontroller og begge tidligere-release-opgraderinger består for kodecommit `218eb171bd78420998c5e9a425e9c652a0734717`. Brugeren har den 19. december 2026 godkendt frigivelse til main og fravalgt faktisk HA-adgangstest som frigivelseskrav. Frigivelsen ændrer ikke automatisk en eksisterende brugerinstallation.

## Valgt runtime og proveniens

- Officielt Node-billede: `node:24.24.0-alpine3.25`. Node forbliver på 24-serien. Distributionens pakker opdateres under bygning.
- npm, npx, Yarn og Corepack fjernes fra runtime. Appen bruger Node-standardbiblioteket og installerer ingen runtime-npm-pakker. Udviklingsværktøjer på udviklerens computer ændres ikke.
- BusyBox, busybox-binsh og ssl_client bygges som revision `1.38.0-r13` fra [Alpines pakkeopskrift](https://github.com/alpinelinux/aports/tree/69dc1c05312f1ceb9859b3fbd2775adeb0a8f112/main/busybox). Kildetarball, checksums, konfiguration og leverandørpatches angives i den fastlåste APKBUILD. Der indføres ingen egne BusyBox-patches.
- Alpines secfixes angiver rettelser til de resterende BusyBox-fund i r10, r11, r12 og r13. Ved kontrollen fandtes den færdige r13-pakke til x86_64, men ikke til aarch64 i de kontrollerede officielle repositories. Samme fastlåste opskrift anvendes derfor til begge arkitekturer.
- Bygningen bruger et separat Alpine-stadie med abuild. En midlertidig byggenøgle signerer de kompilerede pakker. Pakkeinstallationen validerer signaturen uden `--allow-untrusted`; den midlertidige offentlige nøgle fjernes igen efter installation. Privat nøgle, compiler og kildetræ kopieres ikke til runtime.
- Runtime beholder det eksisterende entrypoint, ejerskabstilpasning af SQLite-filer og privilegieskift til node-brugeren. Datastier, slug og volumenidentitet bevares.
- Containerbygning, scanning og runtime-kontroller bruger native amd64- og ARM64-runnere i CI. ARM64-kildebygningen var langsom under QEMU; native ARM64 gør desuden HTTP-, Ingress-, SQLite- og servicebrugerkontroller direkte på begge arkitekturer mulige. GitHub stiller [standard-ARM64-runnere til rådighed for offentlige repositories](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).

Node-versionen er verificeret mod [den officielle Docker-opskrift](https://github.com/nodejs/docker-node/tree/main/24/alpine3.25) og [Node-projektets sikkerhedsudgivelse](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases). Konkrete image-identiteter og værktøjs-/databaseversioner gemmes i sikkerhedsworkflowets artifacts.

## Afprøvede mellemtrin

Den første Node-/Alpine-opdatering reducerede de blokerende fund fra 66 til 9 pr. billede og fjernede Critical-fundet. De resterende 9 var BusyBox-fund. Et minimumskrav til r13 afviste korrekt en ARM64-bygning, hvor kun r9 var tilgængelig. Debian slim-varianter blev også undersøgt, men gav andre blokerende fund og er ikke den valgte runtime. Disse mellemtrin må ikke beskrives som en frigivet løsning.

## Godkendelseskriterier – opfyldt i CI

- Alle fire kombinationer af Dockerfile/Dockerfile.standalone og amd64/arm64 skal generere komplette rapporter og bestå den uændrede sikkerhedspolicy. Restfund, også under blokeringstærsklen, oplyses særskilt.
- Ingen nye undtagelser, skjult filtrering eller sænket alvorlighedsgrænse bruges til at få grøn kontrol.
- De automatiske budget-/API-tests, Ingress-containerkontroller og kontrol af den almindelige servicebruger skal bestå.
- Gemte rækker og regnskabsresultater fra både 0.2.12 og 0.2.15 skal sammenlignes efter opgradering, genstart og containerudskiftning.
- Databaseformat, beregningsregler og eksisterende historiske snapshots må ikke omskrives som følge af runtime-opdateringen.

## Scanningsresultat – 19. december 2026

Testet kode: `218eb171bd78420998c5e9a425e9c652a0734717`. [Sikkerhedskørsel med rapporter/SBOM](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50506442993).

| Billede               | Arkitektur | Fund i alt | High/Critical | Accepterede undtagelser |
| --------------------- | ---------- | ---------- | ------------- | ----------------------- |
| Dockerfile            | amd64      | 0          | 0             | 0                       |
| Dockerfile            | arm64      | 0          | 0             | 0                       |
| Dockerfile.standalone | amd64      | 0          | 0             | 0                       |
| Dockerfile.standalone | arm64      | 0          | 0             | 0                       |

Den oprindelige kontrol fandt 109 forekomster, heraf 66 High/Critical, pr. billede. Den aktuelle kontrol finder ingen matches, heller ikke ved lavere alvorligheder. Det er et dateret scannerresultat mod den anvendte database, ikke en garanti mod ukendte eller senere offentliggjorte sårbarheder. Alle fire jobs genererede og gemte evidens; ingen alvorlighedsgrænser eller undtagelser blev ændret.

## Databevaring og tests

[Funktion og containeropgradering for samme kodecommit](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50506437337):

- 58 automatiske tests består i CI og lokalt med Node 24.24.0.
- Begge containervarianter består native bygning og runtime-kontroller på både amd64 og ARM64: HTTP, SQLite, budgetberegning, genstart og servicebruger. HA-varianten består desuden simulerede Ingress-/rollechecks; serverprocessen kører som UID 1000. Ubrugte pakkehåndteringsværktøjer er fraværende.
- Opgradering fra 0.2.12 (`1d51cbda10449b3e1acb945d7a0ae4061013d8fb`) og 0.2.15 (`755c9e5b4aadd3a42f806bf8f827ecbc8067edf8`) består. Hver test sammenligner data efter opgradering, genstart og containerudskiftning.
- Sammenligningen omfatter alle gemte rækker/revisioner, åbne og lukkede måneder, historiske indkomster, personer, konti, poster, kategorier, betalinger, låste snapshots og regnskabsresultater. Læsning kontrolleres også for utilsigtet omskrivning.
- Databasekode, beregningsregler, betalingslogik, entrypoint, slug, `/data` og volumenidentitet er uændrede i S08. Ingen datamigrering er nødvendig.
- Formatkontrol og HA-app-linter består i Linux-CI. Lokal formatkontrol består med `--end-of-line auto`; standardkontrollen melder kun om Windows-linjeskift fra Git-indstillingen `core.autocrlf=true`. Ingen masseomformatering af eksisterende filer er udført.

Faktisk HA-afprøvning (S01) er ikke udført og er efter brugerens beslutning fravalgt som krav for denne frigivelse. CI-kontrollerne erstatter ikke en faktisk HA-test. Ingen brugerinstallation eller produktionsdatabase opdateres af Git-merge til main.

0.2.16 frigives fra main via [PR #1](https://github.com/Kimax89/HA-Smart-Budget/pull/1). Den ugentlige scanning er konfigureret til mandag kl. 05:17 UTC på main; en planlagt kørsel er endnu ikke dokumenteret. Rapporternes artifacts opbevares i 30 dage; kildecommit, dato og ovenstående run-links gør det tydeligt, hvilken bygning dokumentationen vedrører. Efterfølgende dokumentationsrettelser ændrer ikke det testede runtime-indhold.
