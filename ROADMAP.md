# HA Smart Budget – roadmap

Dette er projektets fremtidige arbejdsplan. Sikkerhed og beskyttelse af gemte data prioriteres før nye funktioner. Planen bygger på kvalitetskontrollen af 0.2.14 og de efterfølgende rettelser i 0.2.15. Den er ikke en ny sikkerhedsrevision.

## Sådan bruges planen

- Arbejd som udgangspunkt i nedenstående rækkefølge. Nye bekræftede sikkerhedsproblemer eller risiko for datatab går foran den øvrige plan.
- **Afventer accept** betyder, at opgaven er prioriteret som forslag, men ikke godkendt til implementering. Oprettelsen af dette roadmap godkender ikke automatisk de enkelte ændringer.
- Godkend en afgrænset arbejdspakke med dens ID'er før implementering. Status ændres derefter til **Godkendt**, **I gang**, **Til kontrol** og til sidst **Afsluttet**.
- En opgave er først afsluttet, når dens acceptkriterier er opfyldt og dokumenteret. Kode, der mangler en påkrævet kontrol, står som **Til kontrol**. Eksplicit fravalg af et frigivelseskrav dokumenteres særskilt og må aldrig fremstilles som en bestået test.
- Gem commit/PR, relevante testresultater og eventuelle begrænsninger ved opgaven. Opdatér planen efter hver levering.
- Faser er milepæle, ikke lovede versionsnumre eller datoer. Fastlæg omfang og eventuelle estimater, når en arbejdspakke godkendes.
- Bevar alle gemte budget- og regnskabsdata. Brug kun fiktive data til automatiske tests. Ingen nulstilling af produktionsdata, skjult historikomskrivning eller ændring af slug, `/data` og volumenidentitet.

## Udgangspunkt – gennemført i 0.2.15

| ID  | Afsluttet ændring                                               | Dokumenteret resultat                                                                                     |
| --- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| B01 | Verificeret Supervisor-version før administratorroller anvendes | Ældre/ukendt Supervisor afvises i de begrænsede adgangstilstande; kræver stabil Supervisor 2026.10.4+     |
| B02 | Vej videre efter revisionskonflikt                              | Lokal kladde kan kopieres, før brugeren bekræfter genindlæsning; serverdata overskrives ikke              |
| B03 | Beskyttelse mod forældede regnskabssvar                         | Et forsinket svar kan ikke overskrive det nye regnskabsår                                                 |
| B04 | Plads til gyldige store Unicode-budgetter                       | HTTP-grænsen er hævet til 4.000.000 bytes; regressionstest dækker et gyldigt budget over den gamle grænse |
| B05 | Databasekontrol i sundhedstjek                                  | Let læsning af months-tabellen; 503 ved utilgængelig database, uden reparation eller nulstilling          |

Baseline: 55 automatiske tests samt CI-kontrol af begge containervarianter og opgradering/genstart/containerudskiftning bestod. Det er ikke en gennemført test på brugerens faktiske Home Assistant-installation. B02 omfatter ikke automatisk fletning; B05 er ikke en fuld integritetskontrol.

Implementering: [0.2.15](https://github.com/Kimax89/HA-Smart-Budget/commit/755c9e5b4aadd3a42f806bf8f827ecbc8067edf8). [Bestået CI før frigivelse](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50405760180).

## Milepæl 1 – sikker adgang og sikkerhedsvedligeholdelse

**Mål:** Verificér adgangsgrænserne og gør sikkerhedsproblemer synlige, før yderligere funktioner bygges.

**Frigivelse 0.2.16 – 19. december 2026, [PR #1](https://github.com/Kimax89/HA-Smart-Budget/pull/1):** S02, S03 og S08 er **Afsluttet**. S01 er **Fravalgt for denne frigivelse – ikke udført**, efter brugerens udtrykkelige beslutning om at frigive til main uden HA-adgangstest. Der findes ingen testinstallation; [testmatrixen](docs/HA-ACCESS-TEST.md) bevares til eventuel senere afprøvning. Alle fire scanninger og native runtime-kontroller består, ligesom 58 tests og opgradering fra 0.2.12/0.2.15. Den ugentlige scanning er konfigureret på main; første planlagte kørsel er endnu ikke dokumenteret. Se [oprindelig CI-evidens](docs/S01-S03-RESULTS.md) og [S08-resultater](docs/S08-RESULTS.md). S04, S06 og S07 har fortsat status **Afventer accept**; S05 er delvist gennemført som beskrevet nedenfor.

| Rækkefølge / ID | Arbejde                                                                                                                                                           | Færdig når                                                                                                                                                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 / S01         | Test på rigtig Home Assistant: administrator/normal bruger, all/admins/admins_edit, direkte API, manglende identitet, sessionsskift og verificering af Supervisor | Testmatrix og resultater er dokumenteret, inklusive klientleverede identityheaders, manglende grupper og gamle sessioner; kræver adgang til en egnet HA-testinstallation. Begge understøttede arkitekturer dækkes før en generel stabilitetsgodkendelse                         |
| 2 / S02         | Tilladelsesliste for Host i standalone                                                                                                                            | Ukendte værter afvises ved både læsning og skrivning; localhost, IPv6 og eksplicit godkendte reverse proxy-værter virker. HA-ingress påvirkes ikke                                                                                                                              |
| 3 / S03         | Container-scanning og softwarefortegnelse (SBOM) i CI                                                                                                             | Begge containervarianter scannes ved relevante ændringer og efter en aftalt fast tidsplan, så nye fund også opdages uden kodeændringer. Politik for relevante fund, undtagelsers udløb, opfølgning og genkontrol er beskrevet. npm-audit alene tæller ikke som containerkontrol |
| 4 / S04         | Fastlås CI-actions til SHA og containergrundlag til digest; indfør opdateringsforslag                                                                             | Bygninger er reproducerbare, og opdateringer kommer som gennemgåelige ændringer med de eksisterende tests                                                                                                                                                                       |
| 5 / S05         | SECURITY.md og understøttelsespolitik                                                                                                                             | Rapporteringsvej, understøttede versioner og opdateringsprocedure er beskrevet; ingen budgetdata eller tokens efterspørges i offentlige Issues                                                                                                                                  |
| 6 / S06         | CSP-beskyttelse mod indlejring på fremmede sider                                                                                                                  | Uønsket indlejring afvises; HA-ingress og Companion-app er testet. Afhænger af S01 og må ikke blokere den nødvendige HA-indlejring                                                                                                                                              |
| 7 / S07         | Begræns standalone-containerens rettigheder og ressourcer                                                                                                         | Afprøvede indstillinger for capabilities, nye privilegier, rootfs og ressourcer bevarer skrivning til `/data`, opgradering og drift. HA's ejerskabstilpasning bevares                                                                                                           |

**S08 – Afsluttet i 0.2.16.** Runtime er opdateret til Node 24.24.0/Alpine 3.25 med leverandørrettet BusyBox og uden ubrugte npm/Yarn-værktøjer. Alle fire scanninger finder 0 matches; alle fire native runtime-kontroller, 58 tests og opgradering fra både 0.2.12 og 0.2.15 består. Dataformat, gemte rækker/snapshots og vedvarende volumen er bevaret. Se [resultat og proveniens](docs/S08-RESULTS.md). Ingen scannerundtagelser er tilføjet. Frigivelse til main opdaterer ikke automatisk den installerede HA-app.

**S05 – Delvist gennemført efter brugerens ønske:** [SECURITY.md](SECURITY.md) angiver GitHub Issues som kanal for alle sikkerhedsunderretninger, med rapporteringsvejledning og krav om at udelade private data og hemmeligheder. Brugeren har udtrykkeligt valgt den offentlige Issues-kanal frem for den tidligere foreslåede private rapporteringsvej. Understøttelsespolitik og opdateringsprocedure afventer fortsat accept; denne dokumentationsændring afslutter ikke hele S05.

S02 og S06 er yderligere sikring. Den tidligere kontrol dokumenterede ikke et fuldt DNS-rebinding-angreb eller en aktuel sessionsomgåelse. S03 påviste konkrete containerfund; S08 dokumenterer deres afhjælpning og den daterede genkontrol. Scannerfund er ikke i sig selv dokumentation for udnyttelighed i appen.

**Godkendelseskriterium for milepælen:** Adgangstests består, ingen bekræftet alvorlig adgangsfejl står uløst, og scanning/opdateringsprocedure er etableret. Manglende HA-adgang må ikke beskrives som en bestået test.

**Afvigelse for 0.2.16:** Brugeren har fravalgt S01 som frigivelseskrav. Dette afslutter ikke hele sikkerhedsmilepælen og ændrer ikke behovet for en faktisk HA-test, hvis senere opgaver som S06 eller D01 kræver den.

## Milepæl 2 – databevaring og gendannelse

**Mål:** Gør bevaring og gendannelse af eksisterende data dokumenterbar også ved fejl. Dette prioriteres før almindelige produktfunktioner.

D06 er **Afsluttet i 0.2.17**, frigivet til main den 20. december 2026 via [PR #2](https://github.com/Kimax89/HA-Smart-Budget/pull/2) efter brugerens godkendelse. Alle øvrige opgaver nedenfor har status **Afventer accept**.

| ID  | Arbejde                                                                                | Færdig når / afhængighed                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D01 | Afprøv HA cold backup og gendannelse på en separat testinstallation                    | Åbne/lukkede måneder, indkomster, konti, kategorier, betalinger og regnskab matcher før/efter, også efter stop/start af appen og genstart af HA-værten. Afhænger af HA-testadgangen i S01                                                                                                      |
| D02 | Udvid opgraderingsmatrix til ældre dataformater                                        | Faktiske tidligere udgaver, herunder den første formatserie og indførelse af kategorier/betalinger, opgraderes uden omskrivning eller tab af historik                                                                                                                                          |
| D03 | Fejltests: fuld disk, skrivebeskyttelse, DB-lås, afbrudt skrivning og eksisterende WAL | Allerede gemte data bevares; mislykket lagring vises aldrig som Gemt; genstart nulstiller intet                                                                                                                                                                                                |
| D04 | Integritetsdiagnostik og forståelige fejl ved beskadigede data                         | SQLite, budgetdokumenter og snapshots kan undersøges kontrolleret. Aftal manuel eller periodisk kontrol; tunge integritetstjek må ikke køre ved hvert HTTP-sundhedstjek. Ingen automatisk destruktiv reparation; originalen bevares                                                            |
| D05 | Fast procedure for fremtidige migreringer og nye snapshotversioner                     | Versionskontrol, transaktion, konsistent backup og kompatibilitetstests er beskrevet og dækket før en faktisk formatændring. Nye snapshots får eksplicit beregnings-/formatversion, når dette indføres. Eksisterende snapshots omskrives ikke; deres fraværende metadata håndteres kompatibelt |
| D06 | Selvstændig backup/eksport og gendannelse                                              | Én fil med alle budget- og regnskabsdata; gendannelse i tom/eksisterende installation kræver validering, bekræftelse, sikkerhedskopi og transaktion. Fuld sammenligning før backup og efter gendannelse dokumenteres. Godkendt af brugeren; implementeringsstatus nedenfor                     |

**Godkendelseskriterium for milepælen:** En dokumenteret gendannelse består, opgraderingsmatrix og fejltests er grønne, og enhver ny dataskrivende funktion følger migrationsproceduren. Kopiering af kun en aktiv SQLite-hovedfil uden WAL er ikke en godkendt backupmetode.

D06-status: Backup-menu, komplet JSON-eksport, valideret transaktionel gendannelse og automatisk sikkerhedskopi er frigivet i 0.2.17. Alle 67 tests, den særskilte HTTP-integritetstest og Chrome-testen består. Personer, konti, poster, kategorier, betalinger, historik, rå JSON og låste snapshots er identiske før/efter. Alle fire native containerkontroller inklusive backup/gendannelse som UID 1000 og opgradering fra både 0.2.12 og 0.2.15 består; alle fire scanninger finder 0 matches. Se [vejledning](docs/BACKUP.md), [integritetsrapport](docs/BACKUP-INTEGRITY.md), [funktion/databevaring](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50549851757) og [sikkerhedskontrol](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50549851735) for kodecommit `841eaac`. Databaseskema, gemte revisionsnumre/snapshots, slug og /data er uændrede; ingen datamigrering er nødvendig. Frigivelse til main opdaterer ikke automatisk en installeret HA-app. Dette gennemfører ikke D01's HA-cold-backup-test eller hele D03/D05.

## Milepæl 3 – stabil daglig brug og vedligeholdelse

**Mål:** Forbindelsesproblemer og driftshændelser skal kunne håndteres uden at miste lokale ændringer eller skabe tvivl om gemte beløb.

Alle opgaver nedenfor har status **Afventer accept**.

| ID  | Arbejde                                                                     | Færdig når / afhængighed                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T01 | Netværkstimeout og afklaring af mistet gemmesvar                            | Klienten undersøger, om en skrivning allerede lykkedes, før den gentages. Tests dækker langsomme svar, afbrydelse og genåbning/lukning fra en anden klient                                                                                                                                                                                       |
| T02 | Tydelige API-fejl, også ved ikke-JSON-svar                                  | Netværksfejl, 403, 409, 413 og 5xx forklares korrekt; kladden bevares ved fejl. Bygger videre på B02 og T01                                                                                                                                                                                                                                      |
| T03 | Strukturerede driftslogs og afgrænset nedlukning                            | DB-/disk-/adgangsfejl kan skelnes med en korrelationsnøgle uden følsomme logs; SIGTERM under aktive requests testes sammen med D03                                                                                                                                                                                                               |
| T04 | Betalingsstatus ved datoskift og genaktivering af fanen                     | Kommende/Overskredet opdateres i korrekt dansk tidszone; låste finansielle snapshots ændres ikke                                                                                                                                                                                                                                                 |
| T05 | Automatiske browsertests                                                    | Vigtige forløb dækkes i en rigtig browser: mobil, tastatur/fokus, native formularvalidering, dialoger og dark mode                                                                                                                                                                                                                               |
| T06 | Trinvis opdeling af frontend-controller og oprydning i CSS                  | API/state, visninger og editor får klare ansvar; gentagne CSS-overrides samles uden designændring. Afhænger af T05 som regressionsværn                                                                                                                                                                                                           |
| T07 | Opdatér drifts- og versionsdokumentation                                    | README, REVIEW og INGRESS skelner korrekt mellem historiske kontroller, den aktuelle version og endnu ikke udførte HA-tests                                                                                                                                                                                                                      |
| T08 | Adskil processtatus og databasens tilgængelighed; varsling om lav diskplads | Liveness og readiness har dokumenterede formål, og containerens sundhedstjek anvender det rette signal. Aftalte grænser varsler lav plads før skrivefejl. Ingen geninitialisering eller blind genstart som løsning på beskadigede data. Supplerer B05 og D04                                                                                     |
| T09 | Beskyt relevant regressionstestdækning i CI                                 | Aftal målbare minimumskrav efter måling af den faktiske dækning. Beregningsinvarianter, parallelle forespørgsler, konfliktløsning, mistede gemmesvar og datoskift dækkes. Angiv tydeligt, hvilke frontendfiler DOM-adapteren ikke instrumenterer; en høj backendprocent må ikke præsenteres som fuld UI-dækning. Samarbejder med T01, T04 og T05 |

**Godkendelseskriterium for milepælen:** Fejlforløb har reproducerbare tests, ingen falsk Gemt-status, og oprydning ændrer hverken fordelingsregler eller historiske tal.

## Milepæl 4 – sikrere og lettere betjening

**Mål:** Gør eksisterende funktioner tydeligere, mere tilgængelige og sværere at bruge forkert.

Alle opgaver nedenfor har status **Afventer accept**.

| ID  | Arbejde                                                                | Færdig når / afhængighed                                                                                                                                                                                                             |
| --- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| U01 | Bekræftelse eller Fortryd ved sletning                                 | Navn og konsekvens er tydelige; tilknyttede poster håndteres; tidligere gemte måneder påvirkes ikke. Vælg forløb før implementering                                                                                                  |
| U02 | Dialognavne, fokus, entydige handlingsknapper og tilgængelige tabeller | Tastatur- og skærmlæserforløb er afprøvet; statusmeddelelser genannoncerer ikke hele tabeller. Verificeres med T05                                                                                                                   |
| U03 | Aktive filtre, antal resultater og forældet kontofilter                | Brugeren kan se og nulstille skjulte begrænsninger, også når en konto ikke findes i den valgte måned                                                                                                                                 |
| U04 | Tydelig status for arvede, endnu ikke gemte måneder                    | Det fremgår, at visningen arver seneste tidligere version. Ingen skjult skrivning ved GET og ingen automatisk fastfrysning uden særskilt accept                                                                                      |
| U05 | Forhåndsvisning ved ændret betalingsrytme                              | Brugeren informeres om ændret betalingsdato og fjernelse af en Betalt-markering før lagring                                                                                                                                          |
| U06 | Mere brugervenlige danske beløbsfelter                                 | Godkendt inputformat og feltgrænser er tydelige; hele øre, validering og beregningsresultater bevares                                                                                                                                |
| U07 | Tydelig betydning af Regnskab og Betalt                                | Brugeren kan forstå forskellen mellem budgetbeløb, månedlig hensættelse og manuel Betalt-markering. Dette afklarer eksisterende funktioner uden at indføre faktiske bankbeløb eller ændre historik. Nye faktiske beløb hører til F04 |

**Godkendelseskriterium for milepælen:** De godkendte forløb består browser- og databevaringstests på åben og låst måned samt for læsebrugere.

## Milepæl 5 – nye produktfunktioner

F01–F05 er en prioriteret kandidat-backlog med status **Afventer accept**. F06 er særskilt godkendt af brugeren og er **Afsluttet i 0.2.19**. De relevante sikkerheds- og databevaringskrav fra milepæl 1–3 skal være opfyldt før frigivelse.

| Prioritet / ID | Forslag                                                   | Beslutning og acceptkriterium                                                                                                                                                                                                           |
| -------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 / F01        | Ændringshistorik med aktør og tidspunkt                   | Aftal indhold, adgang, opbevaring og mulighed for gendannelse. HA-brugere og budgetpersoner holdes adskilt; historiske snapshots bevares. Afhænger af D05                                                                               |
| 2 / F02        | Sammenligning/fletning og nem kladdeeksport ved konflikt  | Udvid B02; vis begge versioner, undgå stille overskrivning og test samtidige ændringer. Automatisk lokal lagring kræver særskilt privatlivsvalg                                                                                         |
| 3 / F03        | Flyt flere poster samlet mellem konti/personer/kategorier | Vis konsekvenser, valider relationer og gem samlet eller slet ikke; tidligere måneder forbliver uændrede                                                                                                                                |
| 4 / F04        | Budget kontra faktiske betalinger                         | Aftal datamodel og betydningen af faktiske beløb. En Betalt-markering er i dag ikke et bankbilag eller et faktisk beløb; eksisterende regnskabssemantik må ikke ændres skjult                                                           |
| 5 / F05        | Overførselsforslag ved flere fælleskonti                  | Aftal fordelingsregel; konkrete konto-til-konto-forslag skal summere til de eksisterende nettobidrag. Programmet udfører ingen bankoverførsler                                                                                          |
| Afsluttet / F06 | Historik med Chart.js og udvikling i udgiftsposter        | Valg af enkelte måneder eller hele år, valg af poster med checkbokse og valg mellem fuldt postbeløb og månedens budgetbeløb. Historiske værdier, navneændringer, slettede poster og manglende måneder vises uden ændring af gemte data. |

F06-status: frigivet i 0.2.19 den 2026-12-20 via [PR #4](https://github.com/Kimax89/HA-Smart-Budget/pull/4) med lokalt leveret Chart.js 4.6.3. Alle 82 tests består, inklusive read-only API, låste værdier, perioder, begge beløbsvalg, checkbokse, sene svar og grafoprydning. [CI før frigivelse](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50621936277) bekræfter begge containervarianter på amd64/arm64 samt bevarelse af data ved opgradering fra 0.2.12, 0.2.15, 0.2.17 og 0.2.18, genstart og containerudskiftning. [Alle fire sikkerhedsscanninger bestod](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50621936203). Chrome-kontrol med fiktive data bekræfter den rigtige graf og skift mellem 12.000 kr. og 1.000 kr.; alle 36 gemte måneder, heraf 24 låste, var identiske efter kontrollen. Backup/gendannelse bevarer identiske rå rækker og regnskabsvisninger, også efter genåbning. En uafhængig kodegennemgang fandt ingen handlingskrævende fejl. Databaseskema, gemte rækker/snapshots, slug og /data er uændrede. Valgene er midlertidige visningsvalg og indgår ikke i budgetdata. Der findes fortsat ingen rigtig HA-testinstallation; lokale browser- og containerkontroller erstatter ikke en Supervisor-test.

## Næste foreslåede arbejdspakke

1. **S04–S05:** fastlås og vedligehold byggegrundlaget, og færdiggør understøttelsespolitik og opdateringsprocedure. Sikkerhedsrapportering er dokumenteret i SECURITY.md; det resterende arbejde afventer brugerens accept.
2. **D01–D03:** verificér backup/gendannelse og udvid databevaringstestene, før almindelige funktioner prioriteres. D01 kræver en separat HA-testinstallation; fravalget af S01 i 0.2.16 erstatter ikke en gendannelsestest.
3. **S06–S07:** afslut den resterende sikring efter godkendelse og med de nødvendige HA-tests for S06.

S06–S07 afslutter den første sikkerhedsmilepæl før yderligere produktudvidelser. Testarbejde i milepæl 2 kan køre samtidig, hvis det ikke forsinker et bekræftet sikkerhedsproblem. D06 blev særskilt prioriteret og godkendt af brugeren og er frigivet i 0.2.17.

## Dækningskontrol mod kvalitetskontrollen

Roadmappet er sammenholdt med alle tre lokale delrapporter og den samlede forbedringsliste. Tabellen viser, hvor arbejdet følges op; den er ikke dokumentation for, at planlagte opgaver allerede er udført.

| Fund eller forslag                                                                                | Dækket af                                                                                            |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Ældre Supervisor, revisionskonflikt, regnskabskapløb, HTTP-størrelse og manglende DB-sundhedstjek | B01–B05; resterende HA-verifikation i S01, udvidet konfliktflow i F02 og dybere diagnostik i D04/T08 |
| Host-kontrol, indlejring, forsyningskæde, container-scanning og begrænsede rettigheder            | S02–S04 og S06–S07                                                                                   |
| Sikkerhedsrapportering og faktisk HA-adgangstest                                                  | S05 og S01                                                                                           |
| Backup, gendannelse, ældre opgraderinger, disk-/DB-/crashfejl og WAL                              | D01–D03 og D06                                                                                       |
| Integritet, lav diskplads, migreringer og versioner af nye snapshots                              | D04–D05 og T08                                                                                       |
| Driftslogs, korrelation uden private data og kontrolleret nedlukning                              | T03                                                                                                  |
| Timeout, mistet PUT-svar, ikke-JSON-fejl og tværgående regressionstests                           | T01–T02, T05 og T09                                                                                  |
| Betalingsstatus ved datoskift og ændring af betalingsrytme                                        | T04 og U05                                                                                           |
| Tilgængelighed, synlige filtre, forældet kontofilter og beløbsinput                               | U02–U03 og U06                                                                                       |
| Sletning/fortryd, arvede måneder og tydelig regnskabsbetydning                                    | U01, U04 og U07                                                                                      |
| Controller/CSS-oprydning og ajourført dokumentation                                               | T06–T07                                                                                              |
| Ændringshistorik, kladder/fletning, afhængige poster, faktiske betalinger og flere fælleskonti    | F01–F05; eksisterende databeskyttelse og rollekrav bevares                                           |

Gennemgangen præciserede især driftskontroller, tilbagevendende scanning, snapshots og testdækning. De fem oprindelige rettelser genåbnes ikke som fejl; deres udvidelser følges under egne ID'er. Alle nye og præciserede fremtidige arbejdspakker afventer fortsat brugerens accept.

## Opfølgning og grundlag

- Ved næste arbejdsstart: kontrollér seneste kode og roadmap-status; vælg den første godkendte opgave med opfyldte afhængigheder.
- Ved afslutning: opdatér status, tilføj dokumentation for test og noter resterende begrænsninger. Flyt kun reelt gennemførte opgaver til Afsluttet.
- Ved nye fund: vurder sikkerhed, risiko for datatab og driftsstop før brugervenlighed og øvrige produktønsker.
- De oprindelige lokale rapporter findes i `audit-2026-12-18/security/security.md`, `audit-2026-12-18/data/data.md` og `audit-2026-12-18/ui/ui.md`. De beskriver 0.2.14 og er historisk evidens, ikke en liste over aktuelle uløste fejl. Rapporterne er lokale og indgår ikke i GitHub-repositoryet.
- Denne plan ændrer ingen programfunktioner eller budgetdata. Lokale arbejdsregler i AGENTS.md forbliver lokale og publiceres ikke med planen.
