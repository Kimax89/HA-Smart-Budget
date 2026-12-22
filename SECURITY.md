# Sikkerhedspolitik

## Rapportering

Alle sikkerhedsunderretninger om HA Smart Budget skal oprettes som et issue her:

[Rapportér via GitHub Issues](https://github.com/Kimax89/HA-Smart-Budget/issues)

Medtag gerne:

- Appens versionsnummer og om den kører som Home Assistant-app eller i standalone Docker.
- Relevant miljø, eksempelvis Home Assistant-/Supervisor-version og arkitektur.
- En kort beskrivelse af problemet, dets mulige konsekvens og den forventede adfærd.
- Trin til at genskabe problemet med fiktive data samt relevante, anonymiserede fejlmeddelelser.

Issues er offentlige. Del aldrig adgangskoder, tokens, personoplysninger, produktionsdatabaser eller private budget- og regnskabsdata. Brug fiktive eksempler, og fjern følsomme oplysninger fra logs og skærmbilleder før offentliggørelse.

Rapportens vurdering, eventuelle rettelser og opfølgning følges i det tilhørende issue.

## Understøttede versioner

Sikkerhedsrettelser vedligeholdes i den senest frigivne version på `main` med et versionsmærke `vX.Y.Z`. Aktuelt er det 0.2.21. Ældre versioner får ikke separate rettelsesudgivelser; opdatér den eksisterende installation efter [opdateringsproceduren](docs/UPDATING.md). Arbejdsgrene og draft-PR'er er ikke frigivne versioner.

Home Assistant-appen og standalone Docker på amd64 og arm64/aarch64 er omfattet. Node-runtime følger den fastlagte 24-serie; andre Node-hovedversioner er ikke omfattet af projektets testgrundlag. Home Assistant-installation kræver Supervisor. Begrænsede adgangstilstande kræver den Supervisor-version, der er angivet i [Ingress-vejledningen](docs/INGRESS.md).

Appen er fortsat markeret experimental. S01 i [roadmap](ROADMAP.md) er afsluttet efter brugerens bekræftede afprøvning i en rigtig Home Assistant-installation med forskellige brugerniveauer. D01's særskilte HA-backup-/gendannelsestest er ikke gennemført. Automatiske container- og adgangstests og brugerens manuelle HA-test er forskellige kontrolgrundlag. Der loves ingen bestemt svartid eller rettelsesfrist. Bekræftede alvorlige sikkerhedsproblemer og risiko for datatab prioriteres før nye funktioner.

## Sikkerhedsopdateringer

CI scanner begge containervarianter på begge arkitekturer ved ændringer og ugentligt. Vedligeholderen vurderer fund efter [scanningspolitikken](docs/CONTAINER-SECURITY.md). Afhængighedsopdateringer skal gennemgås som PR'er og bestå de relevante sikkerheds-, backup- og databevaringskontroller før frigivelse; der er ingen automatisk sammenfletning eller opdatering af brugerinstallationer.

Se [byggegrundlaget](docs/BUILD-INPUTS.md) for fastlåste referencer, opdateringsforslag og begrænsninger i reproducerbarheden. En bestået scanning er en dateret kontrol, ikke en garanti mod alle sårbarheder.
