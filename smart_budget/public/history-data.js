export const historyMetrics = {
  amount: 'Postens fulde beløb',
  monthlyAmount: 'Månedens budgetbeløb',
};
export const monthLabel = (month) =>
  new Intl.DateTimeFormat('da-DK', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T12:00:00Z`));
export const monthsInYear = (year) =>
  Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
export const selectedPeriods = (selection) => [...selection].sort();
export const seriesIndex = (id) =>
  [...id].reduce((value, char) => (Math.imul(value, 31) + char.charCodeAt(0)) >>> 0, 0) % 8;

export function historyRows(records) {
  const rows = new Map();
  for (const record of [...records].sort((a, b) => a.month.localeCompare(b.month))) {
    if (!record.saved) continue;
    for (const item of record.items) {
      let row = rows.get(item.id);
      if (!row) {
        row = { id: item.id, points: new Map() };
        rows.set(item.id, row);
      }
      row.name = item.name;
      row.accountName = item.accountName;
      row.points.set(record.month, item);
    }
  }
  const collator = new Intl.Collator('da-DK', { sensitivity: 'base' });
  return [...rows.values()].sort(
    (a, b) =>
      collator.compare(a.name, b.name) ||
      collator.compare(a.accountName, b.accountName) ||
      a.id.localeCompare(b.id),
  );
}
export function historyValues(row, months, metric) {
  if (!Object.hasOwn(historyMetrics, metric)) throw new Error('Ugyldig beløbsvisning.');
  return months.map((month) => row.points.get(month)?.[metric] ?? null);
}
