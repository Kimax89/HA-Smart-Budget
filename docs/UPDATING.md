# Sikker opdatering og bevarelse af data

Proceduren gælder den eksisterende installation af Smart Budget. En frigivelse på GitHub opdaterer ikke automatisk appen i Home Assistant eller en kørende Docker-container.

## Før opdateringen

1. Vent på, at åbne browserfaner viser, at ændringer er gemt. Download en komplet backup under **Backup**, og gem filen privat uden for appens datavolumen. Kontrollér filens dato og at download er gennemført. Se [backupvejledningen](BACKUP.md) for indhold og gendannelse.
2. Notér installeret version. Læs målversionens ændringslog, kompatibilitetskrav og eventuelle migrationsoplysninger. Brug en frigivet version med bestået CI.
3. I Home Assistant: opret også en HA-backup, der inkluderer Smart Budget, før opdateringen. Projektets JSON-backup og en HA-backup har forskelligt omfang. HA cold backup/gendannelse er endnu ikke afprøvet på en rigtig testinstallation (D01).
4. I standalone: behold samme projektmappe, Compose-projektnavn og eksisterende `budget-data`-volumen monteret på `/data`. Ved egne mounts bevares den samme datamappe. Notér volumenidentiteten, før containeren udskiftes.

## Home Assistant

Opdatér den allerede installerede **Smart Budget** gennem Home Assistants appindstillinger. Behold appens konfiguration og datalager. Afinstallation/geninstallation er ikke en opdateringsmetode. Slug forbliver `smart_budget`; vedvarende data ligger i `/data` i appen.

Efter start: genindlæs browserfanerne, kontrollér versionen og se efter fejl i appens log. Sammenhold personer, konti, poster, kategorier og betalingsmarkeringer i en gemt åben måned samt en tidligere afsluttet måned og dens regnskab med tilstanden før opdateringen. Brug den samme brugeradgang som før.

## Standalone Docker

Hent den ønskede frigivne kode i den eksisterende projektmappe. Fra samme mappe og med samme Compose-projektnavn som hidtil:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 smart-budget
```

Dette udskifter containeren og genbruger den navngivne volumen. Brug ikke `docker compose down -v`, `docker volume rm` eller et nyt projektnavn som led i opdateringen: det kan fjerne data eller tilknytte en ny tom volumen. Et eksisterende datalager må ikke erstattes med eksempeldatabaser eller seeds.

Genindlæs browseren og udfør samme kontrol af gemte åbne/lukkede måneder, historiske indkomster, konti, poster, kategorier, betalinger og regnskab som beskrevet for HA.

## Ved fejl eller mistanke om manglende data

Stop nye redigeringer og bevar det oprindelige datalager og backupfiler. Undersøg først, om den eksisterende volumen er monteret korrekt; en tom visning må ikke føre til nulstilling eller seedning. Del kun anonymiserede fejl og fiktive eksempler i [Issues](https://github.com/Kimax89/HA-Smart-Budget/issues).

Gendannelse gennem **Backup** erstatter alle gemte budgetdata og kræver en bevidst bekræftelse. Følg [gendannelsesproceduren](BACKUP.md); den validerer filen og opretter en sikkerhedskopi før udskiftningen. Gendan helst først i en separat testinstallation, og sammenlign alle måneder og låste snapshots. Den oprindelige installation og backup bevares under undersøgelsen.

En ældre programversion må ikke startes på et nyere ukendt databaseskema. En eventuel tilbagerulning skal bruge en kompatibel version og en passende backup af hele tilstanden; kopiering af en aktiv SQLite-hovedfil uden dens WAL er ikke en konsistent backup.

## Frigivelseskrav for vedligeholderen

- Alle relevante tests og sikkerhedskontroller skal bestå for frigivelsescommittet på begge arkitekturer og begge containervarianter.
- Opgradering fra de fastlåste tidligere versioner skal bevare alle rå gemte rækker, historiske indkomster, relationer, betalinger, revisioner, åbne/lukkede måneder og låste snapshots samt regnskabsresultater efter genstart og containerudskiftning.
- Backup/gendannelse skal give identiske data før/efter. Tests må kun bruge fiktive data.
- Nye migreringer kræver versionskontrol, transaktion, kompatibilitetstest og en konsistent gendannelig backup før destruktive ændringer. Ukendte nyere skemaer afvises; historiske snapshots omskrives ikke som opdateringsmetode.
- Opdatér versioner, ændringslog, understøttelsesoplysninger og roadmap. Registrér commit, CI-links og begrænsninger. De udestående HA-tests må ikke beskrives som beståede.
