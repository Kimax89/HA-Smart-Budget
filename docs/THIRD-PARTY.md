# Tredjepartsbiblioteker

## Chart.js til Historik

- Bibliotek: [Chart.js 4.6.3](https://github.com/chartjs/Chart.js/releases/tag/v4.6.3), MIT-licens.
- Officiel npm-pakke `chart.js@4.6.3`, fastlåst i `smart_budget/package-lock.json` med registry-integritet.
- Den uændrede officielle UMD-distribution ligger i `smart_budget/public/vendor/chartjs/chart.umd.min.js` og indlæses lokalt ved behov. Der bruges ingen CDN eller eksterne forespørgsler til at tegne budgetdata.
- Den inkluderede `@kurkle/color`-version er 0.6.6, også MIT. Begge licenser følger med i vendor-mappen.
- Bundle-SHA-256: `aa7281a46b2bee72d57d87f710ff7d4e085b6c44681b0eb79556dd2513c96ea8`.

`scripts/vendor-chart.mjs` kopierer distribution og licenser fra de fastlåste npm-pakker. Kør `npm ci --ignore-scripts` i `smart_budget`, og derefter `node scripts/vendor-chart.mjs` fra projektroden ved en gennemgået opdatering. Scriptet afviser en anden Chart.js-version eller uoverensstemmende inkluderet farvebibliotek, indtil versionen er gennemgået.

Tests kontrollerer bundle-version, kontrolsum, identiske bytes mod npm-pakken og licensfiler. Git-attributten for UMD-filen bevarer dens oprindelige bytes ved checkout på både Windows og Linux. Vendor-distributionen formateres ikke med Prettier.

Node-serveren bruger fortsat standardbiblioteket; Chart.js er en statisk browserafhængighed. Docker kopierer de færdige browserfiler og installerer ingen npm-pakker ved opstart. CI kontrollerer de fastlåste browserafhængigheder med npm audit og scanner de færdige containerbilleder med Syft/Grype.
