# Backup og gendannelse

Åbn **Backup** i menuen. Funktionen er tilgængelig for brugere med redigeringsadgang. Når `admins_edit` er slået til, har kun administratorer adgang til både download og gendannelse; øvrige brugere beholder deres adgang til Overblikket.

## Download

**Download komplet backup** henter én JSON-fil med alle gemte måneder og år. Filen indeholder:

- Alle personer og deres historiske indkomster og fordelingsindstillinger.
- Konti, ejere og ikoner samt fælles og personlige budgetposter med beløb, betalingsrytme og betalingsdag.
- Kategorier og registrerede betalinger.
- Åbne, lukkede og genåbnede måneder, revisionsnumre og gemmetidspunkter.
- De oprindelige låste regnskabssnapshots uden genberegning.

Backupen læser en konsistent SQLite-tilstand, inklusive gemte data i WAL. Oprindelige JSON-tekster og historiske felter bevares. Måneder, som kun vises ved at arve en tidligere måned og aldrig er gemt særskilt, bliver ikke oprettet som nye rækker; samme arv genskabes fra de gemte måneder.

Filen har format-id `ha-smart-budget`, formatversion 1, databaseversion 1, oprettelsestidspunkt, alle rå månedsrækker og en SHA-256-kontrolsum. Den er læsbar JSON uden kryptering. Gem den privat. Kontrolsummen bruges til at opdage beskadigelse; den er ikke en signatur fra en betroet afsender.

Backupen omfatter appens budget- og regnskabsdatabase. Browserens lokale tema/filtre, Home Assistant-indstillinger, tokens og tidligere sikkerhedskopifiler er ikke en del af budgetdatabasen og eksporteres ikke. Brug fortsat Home Assistants backup til en samlet installation med konfiguration.

## Gendan

1. Vælg JSON-filen under **Gendan fra backup**.
2. Tryk **Gendan alt data**, og bekræft, at alle nuværende budget- og regnskabsdata skal erstattes af filens indhold.
3. Programmet validerer format, version, kontrolsum, måneder, relationer, betalinger og snapshots, før der skrives.
4. Der oprettes en konsistent sikkerhedskopi af de aktuelle data i `/data/backups/before-restore-….json`. Den skrives færdig, før databasen ændres. Mislykkes sikkerhedskopien, afbrydes gendannelsen.
5. Alle rækker udskiftes i én SQLite-transaktion. De gendannede rækker sammenlignes med backupen, og databasens integritet kontrolleres før commit. Ved fejl rulles alle databaseændringer tilbage.

Downloadlinket til sikkerhedskopien fra før seneste gendannelse vises på Backup-siden, også efter genstart. Ældre sikkerhedskopier bevares i `/data/backups`; der sker ingen automatisk sletning. De følger med den vedvarende datamappe ved containeropdateringer. Hold øje med diskforbruget ved mange gendannelser.

Hvis en anden fane har gemt data, siden Backup blev åbnet, afvises gendannelsen med en konflikt. Åbn Backup igen for at hente den aktuelle tilstand. Gamle browserfaner kan heller ikke gemme over en gendannet database: deres HTTP-revisionsmarkører bliver ugyldige efter gendannelse og servergenstart. Selve de gemte revisionsnumre og snapshots ændres ikke af denne beskyttelse.

Der flettes ikke med eksisterende data. En tom, gyldig backup gendanner et tomt budget efter samme bekræftelse og sikkerhedskopiering. Ukendte nyere formater og databaseskemaer afvises. Maksimal filstørrelse er 128 MiB; for store backups afvises uden beskæring eller tab af rækker.

## Verifikation

Se [integritetstesten](BACKUP-INTEGRITY.md). Tests bruger kun fiktive data og åbner aldrig en eksisterende produktionsdatabase. Funktionens test erstatter ikke en afprøvning af Home Assistants egen backup/gendannelse.
