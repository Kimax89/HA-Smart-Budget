# Integritetstest af Backup

## Frigivelse 0.2.17

Frigivet til main den 20. december 2026 via [PR #2](https://github.com/Kimax89/HA-Smart-Budget/pull/2) efter brugerens godkendelse. Den testede runtime-kode er `841eaac60b71b6c1fa54eff2dd0c1defede3f6d3`; de efterfølgende frigivelsesændringer omfatter kun dokumentation og changelog.

[Funktion, backupintegritet, alle fire native containerkontroller og begge tidligere-release-opgraderinger](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50549851757) er bestået. [Alle fire sikkerhedsscanninger](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50549851735) er bestået med 0 matches. Databaseskema, slug og vedvarende /data bevares, og opdateringen kræver ingen datamigrering. En eksisterende brugerinstallation opdateres først, når brugeren installerer opdateringen.

## Resultat

**Bestået lokalt den 19. december 2026 kl. 22:40 UTC med Node 24.24.0. Alle 67 automatiske tests består.** Der er kun anvendt nyoprettede databaser med fiktive data. Ingen eksisterende bruger- eller produktionsdatabase er åbnet.

Testen henter backupfilen gennem HTTP, skriver den til disk, ændrer testbudgettet, uploader den læste fil til gendannelses-endpointet og sammenligner alt indhold med fuld `deepEqual`. Kontrolsummerne nedenfor er supplerende dokumentation.

| Kontrol                                                    | Resultat         |
| ---------------------------------------------------------- | ---------------- |
| Alle rå månedsrækker før backup mod filens indhold         | Identiske        |
| Alle rå månedsrækker før backup mod efter gendannelse      | Identiske        |
| Månedsvisninger, nedarvet måned og årsregnskaber før/efter | Identiske        |
| Sikkerhedskopi mod data umiddelbart før gendannelse        | Identiske        |
| Ny databaseforbindelse efter gendannelse                   | Identiske rækker |
| SQLite `PRAGMA integrity_check`                            | `ok`             |

## Testindhold

Otte gemte måneder i årene 2028–2031, inklusive åbne, lukkede, genåbnede og eksplicit tomme måneder samt en endnu ikke særskilt gemt måned, der arver tidligere data. Testen omfatter forskellige historiske indkomster, automatisk/procentvis/fast fordeling, personlige/fælles konti, ikoner, fælles/personlige poster, alle fire betalingsintervaller og begge fordelingsmåder, betalingsdag 31, kategorier og betalinger.

Summeret over de gemte månedsversioner omfatter datasættet 14 personversioner, 21 kontoversioner, 52 postversioner, 12 kategoriversioner og 6 betalingsmarkeringer. Fire måneder har låste snapshots. Historiske dokumenter uden senere standardfelter og med ekstra metadata samt deres oprindelige JSON-formatering bevares også. En åben kladde med en endnu ikke afslutningsklar fordeling bevares.

Alle databasefelter sammenlignes: `month`, `state`, `revision`, `closed`, `snapshot`, `updated_at`. Dermed kontrolleres også de oprindelige JSON-strenge byte for byte, tidsstempler og revisionsnumre. Låste snapshots genberegnes ikke under gendannelse.

## Kontrolsummer fra den lokale kørsel

SHA-256 af alle rå månedsrækker:

```text
Før:   837cc0803dedc59bc765532ea39be75dd002de6f2c0e0035bea88dc4fc8a516d
Fil:   837cc0803dedc59bc765532ea39be75dd002de6f2c0e0035bea88dc4fc8a516d
Efter: 837cc0803dedc59bc765532ea39be75dd002de6f2c0e0035bea88dc4fc8a516d
```

SHA-256 af den samlede sammenligning af rå rækker, månedsvisninger, arvet måned og årsregnskaber:

```text
Før:   f03068c66968f425bab2d68a5ee3926fcf21dc2b44ceb2e08a726bc4d0f1a7d4
Efter: f03068c66968f425bab2d68a5ee3926fcf21dc2b44ceb2e08a726bc4d0f1a7d4
```

De lokale fiktive testfiler og JSON-evidens findes i `outputs/backup-integrity/run-Hjp8MU/`, som er udelukket fra Git. Hver ny testkørsel har egne oprettelsestidspunkter og derfor egne kontrolsummer; ligheden inden for samme kørsel er kravet.

## Fejl- og adgangstests

- Beskadigede filer, manglende felter, dublerede måneder, ugyldige relationer/snapshots og nyere format-/databaseversioner afvises uden at ændre eksisterende data.
- Ukendt databaseskema afvises, så ukendte tabeller eller kolonner ikke udelades eller slettes.
- En fejl midt i indsættelsen ruller hele transaktionen tilbage. Hvis sikkerhedskopien ikke kan skrives, afbrydes før sletning. Den gemte sikkerhedskopi sammenlignes også.
- Import i en tom installation og import af en gyldig tom backup er afprøvet. En backup over den almindelige 4 MB-grænse for en enkelt måneds lagring kan gendannes intakt.
- Samtidige ændringer giver konflikt. Gamle browserfaner kan ikke gemme over gendannede data, heller ikke efter en servergenstart. HTTP-revisionsmarkørernes serverdel ændres bevidst; de er ikke gemte budgetdata.
- Læsebrugere nægtes backup-download, status, sikkerhedskopier og gendannelse. CSRF-/Host-beskyttelse gælder også for gendannelse.
- De faktiske UI-handlere testes med en DOM-adapter og den rigtige datalagring: menuvalg, download, filvalg, annulleret bekræftelse og efterfølgende gendannelse. Dette er ikke en visuel browsertest.

## Gentagelse og CI

En lokal Chrome-test er også gennemført med en separat fiktiv database: menuen blev åbnet, backup downloadet, samme fil valgt i filvælgeren og gendannelse bekræftet. Siden viste **8 måneder er gendannet** og et downloadlink til sikkerhedskopien. Sammenligning af alle rå rækker før/efter gav identisk SHA-256 `fc85b44478500be7fe8b2bcb9cf9446e2bb15b1ea01b168c58b2d375f7abf1f6` og SQLite-integritet `ok`. Lokal evidens: `outputs/backup-ui/run-wRhmKF/browser-integrity.json`.

Kør fra projektroden med Node 24:

```sh
node --test smart_budget/test/*.test.js
node scripts/check-backup-integrity.mjs
```

CI kører begge kontroller og gemmer `integrity-results.json` som artifact **backup-integrity** i 30 dage. Container-CI kontrollerer runtime på amd64/ARM64 og opgradering fra 0.2.12 og 0.2.15 efter genstart og containerudskiftning; aktuel status fremgår af pull requestens checks. Disse tests erstatter ikke en afprøvning af Home Assistants egen cold backup/gendannelse.

Containerens smoke-test downloader og gendanner desuden en backup gennem HTTP og sammenligner både geneksport og den automatiske sikkerhedskopi med de oprindelige rå rækker. Dette afprøver `/data/backups` og filflush med appens servicebruger på begge containervarianter og arkitekturer.
