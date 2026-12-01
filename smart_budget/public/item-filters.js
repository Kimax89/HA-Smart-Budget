export const itemColumns = [
  { id: 'name', label: 'Post' },
  { id: 'category', label: 'Kategori' },
  { id: 'person', label: 'Type / person' },
  { id: 'account', label: 'Betales fra' },
  { id: 'amount', label: 'Pr. regning' },
  { id: 'monthly', label: 'Denne måned' },
  { id: 'dueDate', label: 'Betalingsdato' },
  { id: 'status', label: 'Status' },
  { id: 'actions', label: 'Handling' },
];
export const itemFilterStatuses = [
  { id: '', label: 'Alle' },
  { id: 'upcoming', label: 'Kommende' },
  { id: 'paid', label: 'Betalt' },
  { id: 'overdue', label: 'Overskredet' },
  { id: 'none', label: 'Ingen betaling denne måned' },
];
const storageKey = 'smart-budget-item-filters:v1';
export const defaultItemFilters = () => ({
  columns: itemColumns.map((column) => column.id),
  accountId: '',
  status: '',
});
export function normalizeItemFilters(value) {
  const defaults = defaultItemFilters();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
  return {
    columns: Array.isArray(value.columns)
      ? defaults.columns.filter((id) => value.columns.includes(id))
      : defaults.columns,
    accountId:
      typeof value.accountId === 'string' && /^[a-zA-Z0-9_-]{0,80}$/.test(value.accountId)
        ? value.accountId
        : '',
    status: itemFilterStatuses.some((status) => status.id === value.status) ? value.status : '',
  };
}
export function loadItemFilters(storage) {
  try {
    return normalizeItemFilters(JSON.parse(storage.getItem(storageKey)));
  } catch {
    return defaultItemFilters();
  }
}
export function saveItemFilters(storage, value) {
  try {
    storage.setItem(storageKey, JSON.stringify(normalizeItemFilters(value)));
    return true;
  } catch {
    return false;
  }
}
export function matchesItemFilters(item, filters) {
  return (
    (!filters.accountId || item.accountId === filters.accountId) &&
    (!filters.status || (item.paymentStatus ?? 'none') === filters.status)
  );
}
