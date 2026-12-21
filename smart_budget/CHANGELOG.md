## Ikke frigivet – D02–D03

- Udvider databevaringstests til faktisk kode fra første formatserie og indførelsen af kategorier, betalinger og kontoikoner.
- Tilføjer fejltests med SQLITE_FULL, databaselås, skrivebeskyttelse, tvungen procesafbrydelse og eksisterende WAL samt reel ENOSPC og filrettigheder i isolerede containere.
- Bevarer den oprindelige SQLite-fejl, hvis SQLite allerede selv har rullet transaktionen tilbage. Ingen ændring af databaseskema, gemte rækker, snapshots, slug eller /data.
- Fjerner en tidligere succesbesked, når en ny lagring begynder, så en efterfølgende fejl ikke ledsages af en gammel “Ændringer gemt”-besked.

## 0.2.20 — 2026-12-21

- Fastlåser Actions, containergrundlag, BuildKit og Dockerfile-frontenden til SHA/digest samt Buildx til en verificeret binærversion.
- Arkiverer officielle signerede Alpine-pakker til begge arkitekturer og installerer dem uden netværk. Bevarer BusyBox-r13 uden den tidligere variable kildebygning.
- Tilføjer kontrol af reproducerbare OCI-bygninger med separate kolde BuildKit-daemoner og sammenligning af manifest, konfiguration og alle komprimerede lag.
- Konfigurerer Dependabot-forslag uden automerge og dokumenterer understøttelse, sikker opdatering, backup og bevarelse af datavolumen.
- Ingen ændringer i databaseformat, beregninger, gemte budget-/regnskabsdata, låste snapshots, slug eller /data. Ingen datamigrering er nødvendig.

## 0.2.19 — 2026-12-20

- Tilføjer Historik med lokalt leveret Chart.js 4.6.3, valg af måneder/hele år og udgiftsposter via checkbokse.
- Graf og tabel kan vise postens fulde beløb eller månedens beregnede budgetbeløb.
- Bruger de gemte værdier fra afsluttede måneder og viser manglende poster/måneder som huller frem for 0 kr.
- Bevarer 0.2.18-designet, mørkt tema og reduceret bevægelse. Historikvisningen ændrer ingen gemte budget- eller regnskabsdata og kræver ingen migration.

## 0.2.18 — 2026-12-20

- Opdaterer det eksisterende grønne design med mere ensartede afstande, diskrete skygger og markering af tabelrækker.
- Tilføjer ikoner og animation ved åbning/lukning af burgermenuen samt overgang mellem menuikon og kryds.
- Animerer kontopaneler og deres pile, også ved gentagne klik og skift mellem smalt og bredt layout.
- Viser en animeret gemmebesked med flueben, når serveren har bekræftet lagringen. Fejl vises fortsat særskilt.
- Bevarer tastaturbetjening og respekterer reduceret bevægelse. Lyst og mørkt tema understøttes fortsat.
- Ingen ændringer af beregninger, databaseskema, gemte måneder, låste snapshots, slug eller /data. Opdater den eksisterende installation for at bevare dens vedvarende data.

## 0.2.17 — 2026-12-20

- Tilføjer menuen Backup med komplet download og gendannelse af budget- og regnskabsdata fra én JSON-fil.
- Gendannelse validerer filen, gemmer en sikkerhedskopi af eksisterende data og udskifter alle månedsrækker transaktionelt med integritetskontrol.
- Bevarer historiske indkomster, rå JSON-tekster, revisionsnumre og låste snapshots uden genberegning. Databaseskema, slug og /data er uændrede.
- Afviser gemmeforsøg fra gamle browserfaner efter gendannelse eller servergenstart ved hjælp af nye HTTP-revisionsmarkører.
- Tilføjer integritetstest for identisk indhold før backup og efter gendannelse, fejlhåndtering og adgangsbeskyttelse.

## 0.2.16 — 2026-12-19

- S08: opdaterer runtime til Node 24.24.0/Alpine 3.25 og installerer distributionens aktuelle rettelser.
- Bygger rettet BusyBox 1.38.0-r13 fra en fastlåst officiel Alpine-opskrift for begge arkitekturer; buildværktøjer og privat signeringsnøgle indgår ikke i runtime.
- Fjerner ubrugte npm/Yarn-værktøjer fra runtime og tester opgradering fra både 0.2.12 og 0.2.15.
- Begrænser Host i standalone til localhost og eksplicit konfigurerede værter; påvirker ikke HA Ingress.
- Tilføjer container-scanning og SBOM for begge varianter/arkitekturer samt ugentlig kontrol og tidsbegrænsede undtagelser.
- S01-testmatrix bevares til senere brug; faktisk HA-adgangstest er ikke udført og er efter brugerens beslutning fravalgt som krav for denne frigivelse.
- Bevarer databaseformat, data-/volumenplacering og historiske snapshots.

## 0.2.15

- Verificerer Supervisor 2026.10.4+ før administratorroller bruges.
- Bevarer lokale kladder ved revisionskonflikter og tilbyder sikker genindlæsning.
- Ignorerer forældede regnskabssvar efter årsskift.
- Tillader gyldige store Unicode-budgetter og kontrollerer databasens tilgængelighed i sundhedstjekket.
- Ingen ændring af databaseskema, gemte måneder eller regnskabssnapshots.

# Ændringslog

## 0.2.14 — 2026-12-01

- Flyttet Filter-knappen til venstre for Tilføj post. Ingen ændring af gemte budgetter, regnskab eller filtervalg.

## 0.2.13 — 2026-12-01

- Filter-knap ved siden af Tilføj post på Budgetposter. Popup med synlige kolonner, Betales fra og Status; Alle er standard for begge dropdowns.
- Anvend gemmer valgene i browseren og lukker vinduet. Nulstil gendanner alle kolonner/konti/statusser, rydder søgningen og lukker vinduet. Luk uden Anvend ændrer ikke det aktive filter.
- Visningsvalg gemmes særskilt fra budget og regnskab. Ingen ændring af databaseformat, data- eller volumenplacering.
- Permanent projektregel om bevaring af alle gemte budgetter og regnskaber. Ny CI-kontrol opdaterer en database fra den fastlåste tidligere udgave og kontrollerer historik, låste snapshots og regnskab efter opdatering, genstart og containerudskiftning.

## 0.2.12 — 2026-11-21

- Konti og budgetposter er som standard klappet sammen, når kontooversigtens bredde kun tillader én konto pr. række. På bredere layout er de fortsat åbne som standard.
- Manuel åbning/lukning huskes særskilt for smalt og bredt layout i den valgte måned, indtil siden genindlæses. Tilpasser sig også ændringer i vinduets bredde.

## 0.2.11 — 2026-11-21

- Tilføjet til/fra-kontakten admins_edit i Home Assistants App-konfiguration (standard false). Administratorer kan redigere; øvrige identificerede brugere kan kun se Overblikket og skifte måned.
- Læsebrugere får ingen redigeringsknapper eller app-menu. API afviser alle ændringer og Regnskab. Budgetternes redigeringstilstand og revisionsnøgler udleveres ikke til læsebrugere.
- Manglende bruger-id afvises; manglende administratorgruppe giver aldrig redigeringsadgang i admins_edit. Standardvalget all er bevaret.
- Tilføjet tests af læsevisning, månedsnavigation og rollebeskyttelse samt udvidet containerkontrol.

## 0.2.10 — 2026-11-21

- Ny Home Assistant-indstilling ingress_access: all (standard) eller admins. Gem og genstart for at ændre adgangen.
- panel_admin: false bevares, så sidepanelet kan vises for alle. Administratorbegrænsning håndhæves på alle appens sider og API-ruter, men skjuler ikke sidepanelet.
- Brugergrupper fra den verificerede Supervisor-proxy bruges uden ekstra API-rettigheder. Manglende grupper afvises i administratortilstand.
- Tilføjet adgangstests og containertest med root-ejet options.json samt forsøg på uautoriseret læsning og ændring.

## 0.2.9 — 2026-11-21

- Byttet kolonnerne Til fællespuljen og Fælles fra egen konto på Overblikket.
- Overførsler vises med fed blå tekst, indtægter med fed grøn tekst. Blåtonen tilpasses dark mode for læsbarhed.
- Personer og budgetposter vises alfabetisk med dansk sortering. Rækkefølgen i budgetdata og fordelingen af øre ændres ikke.

## 0.2.8 — 2026-11-19

- Ingress-panelet er tilgængeligt for alle indloggede Home Assistant-brugere med panel_admin: false.

## 0.2.7 — 2026-11-19

- Dark mode med en tilgængelig toggle til venstre for menuen. Valget gemmes lokalt i browseren. Headerens farver bevares.

## 0.2.6 — 2026-11-19

- Ved åbning vises næste måned, hvis den aktuelle måned er afsluttet. Manuel månedsnavigation er uændret.

## 0.2.5 — 2026-11-19

- Rettet Home Assistant-init: Dockers init anvendes, da appen ikke bruger S6.
- Home Assistant-backup stopper appen midlertidigt, så SQLite kopieres konsistent.
- Home Assistant starter Node som en almindelig bruger efter migrering af ejerskab på eksisterende databasefiler. Historiske budgetter ændres ikke.
- Fast version af Node/Alpine-containeren og fastlåst formatteringsværktøj.
- Adskilt datamodel, validering, betalingsplan og fordeling; ensartet JavaScript, HTML og CSS.
- Ugyldige listeelementer giver en valideringsfejl; nyere databaseversioner afvises uden ændring.
- Statiske filer læses før HTTP-successvar sendes.
- Udvidet CI med App-konfigurationslint, formattering samt test af Ingress, rettigheder, opgradering og vedvarende data.
- Appen er markeret eksperimentel, indtil installation og backup/gendannelse er afprøvet med Supervisor.

## 0.2.4

- Nyt vektorlogo i brugerfladen og ikon til Home Assistant.
