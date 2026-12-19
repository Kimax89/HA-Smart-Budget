# S01–S03: resultat og resterende arbejde

Denne rapport dokumenterer den oprindelige S01–S03-kontrol før afhjælpning. Senere runtime-rettelser og deres resultater følges i [S08-resultater](S08-RESULTS.md); fundtallene nedenfor er historisk evidens.

## Status

- **S01: Til kontrol.** Testmatrix er klar i HA-ACCESS-TEST.md. Brugeren har oplyst, at der ikke findes en HA-testinstallation. Ingen faktisk HA-test er registreret som bestået.
- **S02: Afsluttet på arbejdsgrenen.** Host-kontrol, eksplicitte ekstra værter og negative læse-/skrivetests er implementeret. Ingress-kontrol og begge containervarianter består CI. Ikke frigivet til main.
- **S03: Til kontrol.** Softwarefortegnelser, fulde fundrapporter og policy er afprøvet på begge containervarianter og arkitekturer. Scannerens High/Critical-fund blokerer frigivelse. Den ugentlige kørsel bliver først aktiv, når workflowet findes på main; der er endnu ingen gennemført planlagt kørsel på main.

## Evidens

Testet kode: `ebf0574acd081b254757e1e38e0484f90ca9b228` på `work/s01-s03-access-host-scanning`.

- [Funktion og databevaring](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50475973072): 58 tests, begge containervarianter og opgradering/genstart/containerudskiftning består.
- [Container-scanning](https://github.com/Kimax89/HA-Smart-Budget/actions/runs/50475973040): alle fire scanninger genererede rapporter; alle fire blev derefter blokeret af policyen. Fejlen skyldes fund, ikke manglende scannerresultater.

| Billede               | Arkitektur | Fundforekomster i alt | High/Critical-forekomster | Accepterede undtagelser |
| --------------------- | ---------- | --------------------- | ------------------------- | ----------------------- |
| Dockerfile            | amd64      | 109                   | 66                        | 0                       |
| Dockerfile            | arm64      | 109                   | 66                        | 0                       |
| Dockerfile.standalone | amd64      | 109                   | 66                        | 0                       |
| Dockerfile.standalone | arm64      | 109                   | 66                        | 0                       |

Hvert billede har 65 High-forekomster og én Critical-forekomst. Dette er scanner-matches, ikke antal unikke CVE'er. Critical-match: **CVE-2026-4738, zlib 1.3.2-r1**. High-fund omfatter blandt andet Node, tar, BusyBox, OpenSSL-komponenter og Undici. Pakkeversioner og komplette fund findes i de tilknyttede workflow-artifacts sammen med image-identitet, værktøjsversioner og sårbarhedsdatabasens oplysninger. Fundene er ikke her efterprøvet som udnyttelige i appen; de kræver komponentvis vurdering.

Ingen undtagelser er tilføjet, og alvorlighedsgrænsen er ikke sænket for at opnå en grøn kontrol. De eksisterende baseimages er ikke ændret i S01–S03. Ny opgave S08 foreslår at vurdere og afhjælpe fundene før frigivelse, med genkørsel af både sikkerheds- og databevaringstestene. Ingen produktionstokens eller budgetter er scannet eller uploadet.

## Databevaring og frigivelse

Databaseformat, BudgetStore, beregningsregler, slug, `/data` og volumenidentitet er uændrede. Negative Host-tests sammenligner gemte rækker før og efter afviste requests. Den eksisterende containeropgraderingstest sammenligner historiske rækker, revisioner, indkomster, konti, kategorier, betalinger, låste snapshots og regnskabsresultater efter opgradering, genstart og containerudskiftning.

Version 0.2.16 er forberedt på arbejdsgrenen, ikke frigivet. **Main og brugerens HA-installation er ikke opdateret.** Frigiv først efter godkendt behandling af de blokerende fund og dokumenteret grøn kontrol af de frigivne billeder. S01 skal fortsat stå som uverificeret, indtil en faktisk testinstallation er tilgængelig; en grøn containertest ændrer ikke den status.
