# D02–D03 – ældre data og fejl ved lagring

## Omfang og status

Frigivet som **0.2.21** den 2026-12-22 via [PR #8](https://github.com/Kimax89/HA-Smart-Budget/pull/8), efter indarbejdelse af roadmap-PR #7. Implementeringen er CI-verificeret på kodecommit `3a0a341a2d7c52875a4d2c3736734a90b11d2ed8`; den sidste kontrol før versionsløftet er også bestået på `a8f4adb` med [funktion/databevaring](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50903538282) og [sikkerhed](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50903538272). Kun isolerede, fiktive testdatabaser anvendes. Appens slug, `/data`, volumenidentitet, databaseversion og finansielle beregninger er uændrede. Der er ingen migrering, geninitialisering eller omskrivning af historiske snapshots.

`BudgetStore.transaction` kalder nu kun ROLLBACK, hvis SQLite stadig har en aktiv transaktion. SQLite kan allerede have rullet tilbage ved fx SQLITE_FULL. Den nye regressionstest påviste, at den ekstra rollback tidligere skjulte den oprindelige fejl. Nu bevares fejlen, og efter frigivelse af årsagen kan der gemmes igen.

Frontendens gemmefunktion fjerner desuden en tidligere succesbesked, når en ny lagring begynder. En real-HTTP-test med en vellykket skrivning efterfulgt af en fejl viste ellers, at en gammel “Ændringer gemt”-besked kunne stå ved siden af fejlstatussen. Animeret ind-/udgang og timer annulleres før beskeden skjules; en ny succes vises først efter bekræftet lagring. Design og beregningsregler bevares.

## D02: faktiske tidligere kodeudgaver

| Udgave | Fastlåst commit                            | Dækning                                                         |
| ------ | ------------------------------------------ | --------------------------------------------------------------- |
| 0.1.0  | `d423bd71462d7cbec3ef8d2aad1798cea5085b02` | Første formatserie, uden kategorier, betalinger og kontoikoner. |
| 0.2.0  | `999736b212ca11046b069cbf182c61ea88d6d46e` | Indførelse af kategorier, betalingsdag og månedsbetalinger.     |
| 0.2.2  | `ef0810bb5b815d0f4e46adf797879832c78c598b` | Kontoikoner før den senere kodeopdeling.                        |
| 0.2.12 | `1d51cbda10449b3e1acb945d7a0ae4061013d8fb` | Eksisterende baseline.                                          |
| 0.2.15 | `755c9e5b4aadd3a42f806bf8f827ecbc8067edf8` | Eksisterende baseline.                                          |
| 0.2.17 | `bc555c21f958a6e4674b48c47a43f24433aea7aa` | Backup og gendannelse.                                          |
| 0.2.18 | `6f21b6cfb8d594d8939a57adf9893adda459fcb9` | Tidligere designudgave.                                         |
| 0.2.19 | `eaf1cc4fa5284b053f307492dee0cee08fde5dc7` | Historik.                                                       |
| 0.2.20 | `d4d0790669a80f25b59f2acafe4b2c2ea9a7456f` | Seneste frigivne udgave før denne rettelse.                     |

Den gamle kode opretter selv databasen og baselineværdierne; der fremstilles ikke blot JSON, som antages at ligne et gammelt format. Lokale tests indlæser de tre tidligste kodeudgaver direkte fra deres Git-arkiver med Node 24.24.0. CI bygger hver af de ni tidligere containere, opretter data med den gamle kode og opgraderer samme isolerede volumen til den nye kode. Testen gentages efter genstart og containerudskiftning.

Sammenligningen kræver identiske rå månedsrækker, JSON-tekster, revisionsnumre, gemmetidspunkter, schema-version og schema-definitioner samt identiske låste snapshots og årsregnskaber. Historiske indkomster, automatisk/procentvis/fast fordeling, personlige/fælles konti, intervaller, kategorier og betalinger dækkes, hvor de fandtes i formatet.

Ældre dokumenter kan få kendte visningsstandarder ved læsning: tomme kategori-/betalingslister, automatisk kontoikon, betalingsdag 1, ingen kategori samt beregnet betalingsstatus/dato. Testen tillader kun disse konkrete tilføjelser og kontrollerer deres værdier. Alle oprindelige værdier skal stadig matche. Rå data og regnskabssnapshots skal være helt uændrede; der er ingen generel ignorering af nye felter eller økonomiske forskelle.

CI gemmer separate `upgrade.json`, `restart.json` og `replacement.json` under `outputs/upgrade/<baseline>/` som artifact. De indeholder fase, versionsnummer, antal måneder, kontrolsummer af rå rækker/regnskaber og resultat uden private data. En senere fejl kan derfor ikke skjules af et tidligere bestået resultat. Container-/volumennavne er unikke og begrænset til testen; ingen eksisterende budgetvolumen bruges.

## D03: fejlscenarier

| Scenario                      | Metode                                                                                                                   | Krav                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| SQLite-diskgrænse             | Virkelig SQLITE_FULL via `max_page_count` og et gyldigt stort budget.                                                    | Oprindelig fejlkode bevares; ingen aktiv transaktion eller ændrede data efter fejlen; genåbning og nyt gemmeforsøg virker.                 |
| Fuld filsystemplads           | En separat 4 MiB tmpfs fyldes til faktisk ENOSPC i hver containervariant på begge arkitekturer.                          | HTTP returnerer fejl; rå rækker og regnskab bevares efter frigivelse af plads og genåbning. Ingen budgetvolumen er monteret.               |
| Databaselås                   | En anden ægte SQLite-forbindelse holder `BEGIN IMMEDIATE`.                                                               | Gemning, afslutning og genåbning af en måned fejler uden ændring af gemte data. Testens korte busy_timeout ændrer ikke produktets timeout. |
| Skrivebeskyttet forbindelse   | SQLite `query_only=ON` ved HTTP-gemning/afslutning/genåbning.                                                            | Fejl uden ændrede rækker eller snapshots.                                                                                                  |
| Skrivebeskyttet filsystem     | Ægte fil-/mapperettigheder, som nægter skrivning for UID 1000 i containeren.                                             | Opstart afvises; ingen ny/tom database erstatter den eksisterende. Data matcher efter genoprettelse af rettigheder og genåbning.           |
| Procesafbrydelse før commit   | En separat proces skriver et stort budget med cache-spill til rigtig WAL, stoppes før COMMIT og dræbes uden oprydning.   | Kun den tidligere bekræftede tilstand gendannes; alle rå rækker og regnskaber matcher baseline.                                            |
| Procesafbrydelse efter commit | Proces skriver og bekræfter et stort budget, efterlader faktiske WAL-frames og dræbes uden at lukke SQLite.              | Den nye bekræftede skrivning og hele den tidligere historik bevares efter genåbning, også ved endnu en genåbning.                          |
| Ingen falsk Gemt-status       | Den faktiske frontend-controller kommunikerer via rigtig HTTP med den fejlramte store ved lås, read-only og SQLITE_FULL. | Ingen succesbesked; kladden og før-luk-advarslen bevares. Genforsøg gemmer kun den tilsigtede måned og ændrer ikke tidligere regnskaber.   |

Ved fejl sammenlignes alle testmåneder, personer, indkomster, konti, poster, kategorier, betalinger, revisioner, låste snapshots, schema og regnskabsresultater. SQLite `integrity_check` skal være ok. WAL-testene er ikke kopiering af en aktiv hovedfil uden WAL; det er SQLite selv, som genåbner den oprindelige database med journalen til stede.

## Kontroller og begrænsninger

De 98 tests består lokalt og i CI, inklusive de nye historiske kodeudgaver, real-HTTP-/UI-forløb og procesafbrydelser. Den egentlige ENOSPC- og rettighedstest er bestået på Linux i CI i alle fire kombinationer af variant/arkitektur; udviklingsmaskinen er Windows uden lokal Docker. [Funktion/databevaring](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50902455730) er bestået med alle ni opgraderingsbaselines, fire native container-/filsystemkontroller og fire reproducerbarhedspar. [Alle fire sikkerhedsscanninger](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50902455703) er også bestået. Begge kørsler gælder kodecommit `3a0a341`; efterfølgende rettelser af denne dokumentation ændrer ikke den testede appkode.

Frontendtesten anvender en DOM-adapter med den rigtige controller og HTTP; den er ikke en automatisk visuel browsertest og afslutter ikke T05. Windows-procesafbrydelse og Linux SIGKILL tester procesdød, ikke pludseligt strømsvigt eller en fysisk defekt disk. D01's HA cold backup, D04's integritetsdiagnostik og T03's fulde nedluknings-/logningsarbejde er fortsat særskilte opgaver.
