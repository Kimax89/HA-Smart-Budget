# Tredjepartsbiblioteker

## Arkiverede Alpine-pakker

`smart_budget/build/apk` indeholder uændrede officielle signerede pakker fra Alpine 3.25 til amd64 og arm64. `lock.json` angiver oprindelig downloadadresse, versionsnummer, licens og kontrolsum for hver fil. Pakkerne er byggede leverandørdistributioner; de ændres ikke af projektet. De tilhørende pakkeopskrifter og kildehenvisninger findes i [Alpines aports](https://gitlab.alpinelinux.org/alpine/aports/-/tree/3.25-stable/main) under pakkenavnet eller dens origin-pakke (fx `gcc` for `libgcc`/`libstdc++` og `openssl` for `libcrypto3`/`libssl3`). Eksisterende licensoplysninger og leverandørsignaturer bevares i APK-filerne. Se [byggevejledningen](BUILD-INPUTS.md) for validering og opdatering af hele pakkesættet.

## Chart.js til Historik

- Bibliotek: [Chart.js 4.6.3](https://github.com/chartjs/Chart.js/releases/tag/v4.6.3), MIT-licens.
- Officiel npm-pakke `chart.js@4.6.3`, fastlåst i `smart_budget/package-lock.json` med registry-integritet.
- Den uændrede officielle UMD-distribution ligger i `smart_budget/public/vendor/chartjs/chart.umd.min.js` og indlæses lokalt ved behov. Der bruges ingen CDN eller eksterne forespørgsler til at tegne budgetdata.
- Den inkluderede `@kurkle/color`-version er 0.6.6, også MIT. Begge licenser følger med i vendor-mappen.
- Bundle-SHA-256: `aa7281a46b2bee72d57d87f710ff7d4e085b6c44681b0eb79556dd2513c96ea8`.

`scripts/vendor-chart.mjs` kopierer distribution og licenser fra de fastlåste npm-pakker. Kør `npm ci --ignore-scripts` i `smart_budget`, og derefter `node scripts/vendor-chart.mjs` fra projektroden ved en gennemgået opdatering. Scriptet afviser en anden Chart.js-version eller uoverensstemmende inkluderet farvebibliotek, indtil versionen er gennemgået.

Tests kontrollerer bundle-version, kontrolsum, identiske bytes mod npm-pakken og licensfiler. Git-attributten for UMD-filen bevarer dens oprindelige bytes ved checkout på både Windows og Linux. Vendor-distributionen formateres ikke med Prettier.

Node-serveren bruger fortsat standardbiblioteket; Chart.js er en statisk browserafhængighed. Docker kopierer de færdige browserfiler og installerer ingen npm-pakker ved opstart. CI kontrollerer de fastlåste browserafhængigheder med npm audit og scanner de færdige containerbilleder med Syft/Grype.
