import { BudgetError } from './model.js';

const localHosts = ['localhost', '127.0.0.1', '[::1]'];

function hostname(authority) {
  if (
    typeof authority !== 'string' ||
    !/^(?:\[[0-9a-f:]+\]|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::\d{1,5})?$/i.test(authority)
  )
    throw new BudgetError('Ugyldigt værtsnavn.', 403);
  try {
    return new URL(`http://${authority}`).hostname.toLowerCase();
  } catch {
    throw new BudgetError('Ugyldigt værtsnavn.', 403);
  }
}

// Ports are not identities. Forwarded headers never expand this allowlist.
export function allowedHosts(extra = '') {
  if (typeof extra !== 'string') throw new Error('ALLOWED_HOSTS skal være en tekstliste.');
  const entries = extra ? extra.split(',').map((value) => value.trim()) : [];
  for (const entry of entries) {
    if (hostname(entry) !== entry.toLowerCase())
      throw new Error('ALLOWED_HOSTS må kun indeholde værtsnavne/IP-adresser uden port.');
  }
  return new Set([...localHosts, ...entries.map((value) => value.toLowerCase())]);
}

export function checkHost(request, hosts) {
  if (!hosts.has(hostname(request.headers.host)))
    throw new BudgetError('Værtsnavnet er ikke tilladt for Smart Budget.', 403);
}
