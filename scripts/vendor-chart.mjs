import { readFileSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("../smart_budget/", import.meta.url);
const file = (name) => new URL(name, root);
const pkg = JSON.parse(
  readFileSync(file("node_modules/chart.js/package.json")),
);
const color = JSON.parse(
  readFileSync(file("node_modules/@kurkle/color/package.json")),
);
const bundle = readFileSync(
  file("node_modules/chart.js/dist/chart.umd.min.js"),
);
if (
  pkg.version !== "4.6.3" ||
  !bundle.toString().includes(`Chart.js v${pkg.version}`)
)
  throw new Error(
    "Review the pinned Chart.js version before changing the vendored library.",
  );
mkdirSync(file("public/vendor/chartjs/"), { recursive: true });
copyFileSync(
  file("node_modules/chart.js/dist/chart.umd.min.js"),
  file("public/vendor/chartjs/chart.umd.min.js"),
);
copyFileSync(
  file("node_modules/chart.js/LICENSE.md"),
  file("public/vendor/chartjs/LICENSE.md"),
);
if (!bundle.toString().includes(`@kurkle/color v${color.version}`))
  throw new Error("Review the bundled color dependency before vendoring.");
copyFileSync(
  file("node_modules/@kurkle/color/LICENSE"),
  file("public/vendor/chartjs/COLOR-LICENSE.md"),
);
writeFileSync(
  file("public/vendor/chartjs/package.json"),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      license: pkg.license,
      description:
        "Official UMD browser bundle, served locally; includes @kurkle/color.",
      dependencies: { "@kurkle/color": color.version },
    },
    null,
    2,
  ) + "\n",
);
writeFileSync(
  file("public/vendor/chartjs/provenance.json"),
  JSON.stringify(
    {
      source: `https://github.com/chartjs/Chart.js/releases/tag/v${pkg.version}`,
      npmPackage: `chart.js@${pkg.version}`,
      bundledColor: color.version,
      sha256: createHash("sha256").update(bundle).digest("hex"),
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Vendored Chart.js ${pkg.version}; sha256 ${createHash("sha256").update(bundle).digest("hex")}`,
);
