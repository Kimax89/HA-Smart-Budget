import { BudgetError, calculate, validMonth } from './budget.js';

export function historyMonths(db) {
  return {
    months: db
      .prepare('SELECT month FROM months ORDER BY month')
      .all()
      .map((row) => row.month),
  };
}

export function readHistory(db, values) {
  if (!Array.isArray(values) || values.length > 12)
    throw new BudgetError('Hent højst 12 måneder pr. forespørgsel.');
  const months = [...new Set(values.map(validMonth))].sort();
  if (!months.length) return { months: [] };
  // A read transaction gives one consistent view without creating or changing any month.
  db.exec('BEGIN');
  try {
    const rows = new Map(
      db
        .prepare(
          `SELECT month,state,closed,snapshot FROM months WHERE month IN (${months.map(() => '?').join(',')})`,
        )
        .all(...months)
        .map((row) => [row.month, row]),
    );
    const result = months.map((month) => {
      const row = rows.get(month);
      if (!row) return { month, saved: false, closed: false, items: [] };
      const budget = row.closed
        ? JSON.parse(row.snapshot)
        : calculate(JSON.parse(row.state), month);
      const accounts = new Map(budget.accounts.map((account) => [account.id, account.name]));
      const seen = new Set();
      const items = budget.lines.map((line) => {
        if (
          typeof line.id !== 'string' ||
          typeof line.name !== 'string' ||
          seen.has(line.id) ||
          !Number.isSafeInteger(line.amount) ||
          !Number.isSafeInteger(line.monthlyAmount)
        )
          throw new BudgetError(
            'De gemte historikdata kunne ikke læses. Ingen data er ændret.',
            500,
          );
        seen.add(line.id);
        return {
          id: line.id,
          name: line.name,
          accountName: accounts.get(line.accountId) ?? '',
          amount: line.amount,
          monthlyAmount: line.monthlyAmount,
        };
      });
      return { month, saved: true, closed: Boolean(row.closed), items };
    });
    db.exec('COMMIT');
    return { months: result };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
