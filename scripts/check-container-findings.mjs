import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function evaluateFindings(
  report,
  exceptions,
  dockerfile,
  arch,
  today = new Date().toISOString().slice(0, 10),
) {
  if (!Array.isArray(report?.matches) || !Array.isArray(exceptions))
    throw new Error("Missing or malformed vulnerability report/policy.");
  for (const entry of exceptions) {
    for (const key of [
      "id",
      "package",
      "version",
      "dockerfile",
      "arch",
      "reason",
      "approvedBy",
      "tracking",
      "expires",
    ])
      if (typeof entry[key] !== "string" || !entry[key].trim())
        throw new Error(`Invalid exception: ${key}`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(entry.expires) ||
      !Number.isFinite(Date.parse(entry.expires)) ||
      new Date(entry.expires).toISOString().slice(0, 10) !== entry.expires ||
      entry.expires < today
    )
      throw new Error(`Expired or invalid exception: ${entry.id}`);
    if (Date.parse(entry.expires) - Date.parse(today) > 30 * 86400000)
      throw new Error("Exceptions must expire within 30 days.");
    if (
      !["Dockerfile", "Dockerfile.standalone"].includes(entry.dockerfile) ||
      !["amd64", "arm64"].includes(entry.arch)
    )
      throw new Error("Exceptions require an exact image and architecture.");
    if (!/^https:\/\//.test(entry.tracking))
      throw new Error("Exception requires an HTTPS tracking reference.");
  }
  const blocked = [],
    accepted = [];
  for (const match of report.matches) {
    const vulnerability = match?.vulnerability,
      artifact = match?.artifact;
    if (
      typeof vulnerability?.id !== "string" ||
      typeof artifact?.name !== "string" ||
      typeof artifact?.version !== "string" ||
      !["Unknown", "Negligible", "Low", "Medium", "High", "Critical"].includes(
        vulnerability.severity,
      )
    )
      throw new Error("Malformed vulnerability match.");
    if (!["High", "Critical"].includes(vulnerability.severity)) continue;
    const exception = exceptions.find(
      (e) =>
        e.id === vulnerability.id &&
        e.package === artifact.name &&
        e.version === artifact.version &&
        e.dockerfile === dockerfile &&
        e.arch === arch,
    );
    (exception ? accepted : blocked).push({
      id: vulnerability.id,
      package: artifact.name,
      version: artifact.version,
      severity: vulnerability.severity,
      ...(exception ? { exception } : {}),
    });
  }
  return { totalMatches: report.matches.length, blocked, accepted };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [reportPath, policyPath, dockerfile, arch, outputPath] =
    process.argv.slice(2);
  const result = evaluateFindings(
    JSON.parse(readFileSync(reportPath, "utf8")),
    JSON.parse(readFileSync(policyPath, "utf8")),
    dockerfile,
    arch,
  );
  writeFileSync(outputPath, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (result.blocked.length) process.exitCode = 1;
}
