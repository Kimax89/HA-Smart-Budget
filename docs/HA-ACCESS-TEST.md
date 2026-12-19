# HA-adgangstest (S01)

**Status: Fravalgt for frigivelse 0.2.16 efter brugerens beslutning den 19. december 2026.** Der findes ingen testinstallation. Ingen af nedenstående manuelle HA-tests er udført eller bestået. Unit- og containerprøver med en simuleret proxy erstatter ikke dette. Matrixen bevares som grundlag for eventuel senere HA-afprøvning; den blokerer ikke denne frigivelse.

## Forberedelse

- Brug en separat HA-testinstallation og udelukkende fiktive data. Tilslut ikke produktionsbudgettet. Forbered én administrator og én almindelig aktiv HA-bruger i separate browsersessioner.
- Notér app-commit/version, HA Core-, Supervisor- og OS-version, arkitektur, browser/Companion-version og dato uden tokens eller private brugeroplysninger. Test på både amd64 og aarch64 før generel stabilitetsgodkendelse.
- Opret et lille testbudget med to personer, tre konti, fælles/personlige poster, kategorier og betalinger, en åben og en afsluttet måned. Notér forventede rådighedsbeløb og regnskab. Backup/gendannelse følges særskilt i D01.

## Matrix – gentages på hver arkitektur

| Test                                                                    | Forventning                                                                                                                          | amd64     | aarch64   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------- | --------- |
| all, admins_edit=false: begge brugere åbner sidepanel og API            | Begge kan læse og redigere som konfigureret                                                                                          | Ikke kørt | Ikke kørt |
| admins: administrator og normal bruger                                  | Admin kan åbne/redigere; normal bruger får afslag på sider og API                                                                    | Ikke kørt | Ikke kørt |
| all, admins_edit=true                                                   | Normal bruger ser kun Overblik og kan skifte måned; intet state/revision, Regnskab eller skriverettighed via API. Admin kan redigere | Ikke kørt | Ikke kørt |
| Direkte adgang til appens interne port, uden om Ingress                 | Afslag, uanset klientleverede identity-/forwarded-headers                                                                            | Ikke kørt | Ikke kørt |
| Forfalsket id og system-admin-gruppe fra normal brugers Ingress-session | Supervisor erstatter klientheaders; ingen udvidede rettigheder                                                                       | Ikke kørt | Ikke kørt |
| Manglende bruger-id og manglende grupper                                | Restriktive politikker afviser ukendt identitet; identificeret bruger uden admin-gruppe får højst Overblik i admins_edit             | Ikke kørt | Ikke kørt |
| Gamle sessioner, logout/login og skift mellem konti                     | Ingen fortsat admin-adgang efter sessionsskift; ny sessions rettigheder anvendes                                                     | Ikke kørt | Ikke kørt |
| Gammel, ukendt eller utilgængelig Supervisor ved restriktiv politik     | Kontrolleret afslag ved opstart; ingen åbning/nulstilling af budgetdatabasen som fejlbehandling                                      | Ikke kørt | Ikke kørt |
| Skift politik, gem konfiguration og genstart                            | Ny politik håndhæves for sider og direkte API                                                                                        | Ikke kørt | Ikke kørt |
| Normal brugers PUT/close/reopen, herunder mod låst måned                | Afslag uden ændring af gemte data eller regnskab                                                                                     | Ikke kørt | Ikke kørt |
| Admin ændrer åben måned og afslutter/genåbner                           | Forventede rettigheder; historiske måneder forbliver uændrede                                                                        | Ikke kørt | Ikke kørt |
| Relative moduler, dialoger og navigation via Ingress/Companion          | Ressourcer indlæses korrekt; ingen hostport nødvendig                                                                                | Ikke kørt | Ikke kørt |

Manglende identitetsheaders/ældre Supervisor kan kræve en særskilt disponibel testopsætning. Svæk aldrig en rigtig installations sikkerhed for at gennemføre en negativ prøve. Hvis en prøve ikke kan udføres, registreres den som Ikke kørt med årsag; simuleret evidens holdes adskilt.

## Evidens og afslutning

Gem resultat pr. celle, sanitiserede statuskoder, relevante loguddrag og kontrol af uændrede testmåneder/regnskaber efter afviste writes. Opbevar ikke sessions-URL'er, cookies, adgangskoder eller tokens i rapporten. Registrér fund med reproduktion og forventet/faktisk adfærd. S01 er først Afsluttet, når matrixen er gennemført og eventuelle sikkerhedsfejl er afklaret. Indtil da er adgang på faktisk HA fortsat uverificeret.
