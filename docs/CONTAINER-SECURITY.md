# Container-scanning (S03)

Workflowet **Container security and SBOM** bygger og scanner både Home Assistant- og standalone-billedet for amd64 og arm64. Det kører ved push, pull request, manuel start og hver mandag kl. 05:17 UTC på repositoryets standardgren. GitHub kan forsinke planlagte kørsler; tidspunktet er ikke en overvågningsgaranti.

Syft registrerer komponenter i det byggede billede. Grype scanner denne fortegnelse mod en opdateret sårbarhedsdatabase. Software sendes ikke til en ekstern scanningstjeneste; værktøjerne henter offentlige værktøjer og sårbarhedsdata. Ingen budgetvolumener, testdatabaser eller Home Assistant-token tilsluttes. Kun `contents: read` er nødvendigt.

## Hvad blokerer?

- Alle High/Critical-fund blokerer, også hvis der endnu ikke er en rettet pakkeversion. Ingen generel `ignore-unfixed` eller skjult undertrykkelse.
- Lavere alvorligheder og Unknown bevares i den fulde rapport til vurdering; en grøn kontrol betyder ikke, at billedet er fri for sårbarheder.
- Fejl ved download, scanning eller indlæsning af rapporten giver ikke en grøn kontrol. En manglende/misformet rapport afvises af policy-kontrollen.
- SBOM, fuld fundrapport, værktøjsversioner, databasestatus, image-identitet og policy-resultat gemmes som workflow-artifacts i 30 dage, også når policy blokerer. Fejl før rapportgenerering kan betyde, at kun delvis evidens findes; kørslen er stadig fejlet.

## Vurdering og undtagelser

Ved fejl: gennemgå den konkrete pakke, version, påvirket variant/arkitektur, leverandørens vurdering og rettelsesmuligheder. Opdatér eller fjern den berørte komponent inden frigivelse, med de normale databevaringstests. Hvis løsningen ligger uden for den godkendte arbejdspakke, fremlægges den for brugeren frem for at ændre systemgrundlaget stiltiende.

En undtagelse kræver eksplicit godkendelse og tilføjes i `.github/container-scan-exceptions.json` med præcist sårbarheds-id, pakkenavn/version, Dockerfile og arkitektur. Registrér `reason`, `approvedBy`, HTTPS-`tracking` og `expires` (YYYY-MM-DD, UTC, højst 30 dage frem). Ingen jokertegn for image/arkitektur. Undtagelsen skjuler ikke fundet: den fremgår af policy-resultatet og den fulde rapport. Udløbne/ugyldige undtagelser får kontrollen til at fejle og skal fjernes eller godkendes på ny. Der er ingen undtagelser ved indførelsen.

Projektets vedligeholder følger op på fejlede kørsler før frigivelse og gennemgår rapporterne fra den ugentlige kørsel. En accepteret risiko skal genvurderes ved opdatering af komponenten og senest ved udløbet; dette håndhæves ikke som automatisk brugeraccept. GitHubs workflow-kontrol er ikke i sig selv en branch protection-regel: før frigivelse skal alle fire matrixjobs være grønne for den konkrete commit. Repositoryets adgangspolitik ændres ikke af denne arbejdspakke.

Actions og containergrundlag er fastlåst til SHA/digest fra 0.2.20; se [byggegrundlaget](BUILD-INPUTS.md) for opdateringsforslag, manuel opfølgning og reproducerbar byggeprofil. Workflowet scanner nye bygninger, ikke en allerede installeret HA-container. Dato, image-identitet og databaseoplysninger skal derfor læses sammen med resultatet.

Kilder: [Syft/SBOM Action](https://github.com/anchore/sbom-action), [Grype/Scan Action](https://github.com/anchore/scan-action). Runtime-npm-afhængigheder alene er ikke et dækkende mål for containerens komponenter.
