import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { BudgetStore } from './store.js';
import { BudgetBackups, MAX_BACKUP_BYTES } from './backup.js';
import { historyMonths, readHistory } from './history.js';
import { BudgetError, accountIcons } from './budget.js';
import { allowedHosts, checkHost } from './host-access.js';
import {
  checkIngressAccess,
  checkOverviewRequest,
  validateIngressAccess,
  verifySupervisor,
} from './ingress-access.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/item-filters.js', ['item-filters.js', 'text/javascript; charset=utf-8']],
  ['/theme.js', ['theme.js', 'text/javascript; charset=utf-8']],
  ['/history-view.js', ['history-view.js', 'text/javascript; charset=utf-8']],
  ['/history-data.js', ['history-data.js', 'text/javascript; charset=utf-8']],
  [
    '/vendor/chartjs/chart.umd.min.js',
    ['vendor/chartjs/chart.umd.min.js', 'text/javascript; charset=utf-8'],
  ],
  ['/vendor/chartjs/LICENSE.md', ['vendor/chartjs/LICENSE.md', 'text/plain; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);
for (const module of ['budget', 'model', 'validation', 'payments']) {
  staticFiles.set(`/${module}.js`, [`../src/${module}.js`, 'text/javascript; charset=utf-8']);
}
staticFiles.set('/logo.svg', ['logo.svg', 'image/svg+xml']);
for (const icon of accountIcons.filter((icon) => icon !== 'auto'))
  staticFiles.set(`/icons/${icon}.svg`, [`icons/${icon}.svg`, 'image/svg+xml']);
async function body(req, limit = 4_000_000) {
  if (!req.headers['content-type']?.startsWith('application/json'))
    throw new BudgetError('Brug JSON.', 415);
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new BudgetError('Filen eller budgettet er for stort.', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw new BudgetError('Ugyldig JSON.');
  }
}
export function createServer(
  store,
  {
    ingressOnly = false,
    ingressAccess = 'all',
    extraHosts = '',
    backupDirectory = store.filename === ':memory:'
      ? null
      : path.join(path.dirname(store.filename), 'backups'),
  } = {},
) {
  validateIngressAccess(ingressAccess);
  const hosts = allowedHosts(extraHosts);
  const backups = new BudgetBackups(store, backupDirectory);
  let generation = randomUUID();
  const token = (revision) => `${revision}.${generation}`;
  const untoken = (revision) => {
    if (typeof revision !== 'string' || !revision.endsWith(`.${generation}`))
      throw new BudgetError(
        'Budgettet er genstartet eller gendannet. Genindlæs før du ændrer data.',
        409,
      );
    return revision.slice(0, -generation.length - 1);
  };
  const monthResponse = (row) => ({ ...row, revision: token(row.revision) });
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
    );
    const json = (status, value) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    try {
      const permissions = checkIngressAccess(req, ingressOnly, ingressAccess);
      if (!ingressOnly) checkHost(req, hosts);
      const url = new URL(req.url, 'http://localhost');
      checkOverviewRequest(req, url.pathname, permissions);
      const backupRoute = url.pathname === '/api/backup/restore';
      if (
        ['PUT', 'POST'].includes(req.method) &&
        (backupRoute || url.pathname.startsWith('/api/months/'))
      ) {
        if (
          req.headers['x-budget-request'] !== '1' ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          throw new BudgetError('Forespørgslen skal komme fra budgettet.', 403);
        if (req.headers.origin) {
          let origin;
          try {
            origin = new URL(req.headers.origin);
          } catch {
            throw new BudgetError('Ugyldig oprindelse.', 403);
          }
          if (!ingressOnly && origin.host !== req.headers.host)
            throw new BudgetError('Ugyldig oprindelse.', 403);
        }
      }
      if (req.method === 'GET' && url.pathname === '/api/backup/status') {
        const info = backups.info();
        return json(200, { ...info, revision: token(info.revision) });
      }
      const recovery = /^\/api\/backup\/recovery\/([^/]+)$/.exec(url.pathname);
      if (req.method === 'GET' && (url.pathname === '/api/backup' || recovery)) {
        const filename = recovery
          ? recovery[1]
          : `smart-budget-${new Date().toISOString().replaceAll(':', '-')}.json`;
        const content = recovery ? backups.recovery(filename) : JSON.stringify(backups.export());
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        });
        return res.end(content);
      }
      if (req.method === 'POST' && backupRoute) {
        const data = await body(req, MAX_BACKUP_BYTES + 1024);
        if (!data || typeof data !== 'object' || Array.isArray(data))
          throw new BudgetError('Ugyldig backup.');
        const revision = untoken(data.revision);
        const restored = backups.restore(data.backup, revision);
        generation = randomUUID(); // Old tabs must never overwrite restored data, even if row revision numbers match.
        return json(200, restored);
      }
      if (req.method === 'GET' && url.pathname === '/api/health') {
        try {
          store.db.prepare('SELECT month FROM months LIMIT 1').get();
        } catch {
          return json(503, { status: 'unavailable' });
        }
        return json(200, { status: 'ok' });
      }
      if (req.method === 'GET' && url.pathname === '/api/ledger')
        return json(200, store.ledger(url.searchParams.get('year') ?? ''));
      if (req.method === 'GET' && url.pathname === '/api/history')
        return json(
          200,
          url.searchParams.has('months')
            ? readHistory(
                store.db,
                url.searchParams.get('months') === ''
                  ? []
                  : url.searchParams.get('months').split(','),
              )
            : historyMonths(store.db),
        );
      const match = /^\/api\/months\/(\d{4}-\d{2})(?:\/(close|reopen))?$/.exec(url.pathname);
      if (match && req.method === 'GET' && !match[2]) {
        const row = store.get(match[1]);
        if (permissions.overviewOnly) {
          const { state, revision, ...overview } = row;
          return json(200, { ...overview, permissions });
        }
        return json(200, { ...monthResponse(row), permissions });
      }
      if (match && ['PUT', 'POST'].includes(req.method)) {
        const data = await body(req);
        if (!data || typeof data !== 'object' || Array.isArray(data))
          throw new BudgetError('Ugyldige budgetdata.');
        if (req.method === 'PUT' && !match[2])
          return json(200, monthResponse(store.save(match[1], data.state, untoken(data.revision))));
        if (req.method === 'POST' && match[2])
          return json(
            200,
            monthResponse(store.setClosed(match[1], match[2] === 'close', untoken(data.revision))),
          );
      }
      if (req.method === 'GET' && staticFiles.has(url.pathname)) {
        const [file, type] = staticFiles.get(url.pathname);
        const content = await readFile(path.join(publicDir, file));
        res.writeHead(200, { 'Content-Type': type });
        return res.end(content);
      }
      json(404, { error: 'Siden findes ikke.' });
    } catch (error) {
      if (!(error instanceof BudgetError)) console.error('Request failed:', error.message);
      if (!res.headersSent)
        json(error.status ?? 500, {
          error:
            error instanceof BudgetError ? error.message : 'Serverfejl. Ændringen blev ikke gemt.',
        });
      else res.end();
    }
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await verifySupervisor(
    process.env.INGRESS_ONLY === 'true' ? (process.env.INGRESS_ACCESS ?? 'all') : 'all',
    process.env.SUPERVISOR_TOKEN,
  );
  const dataDir = process.env.DATA_DIR ?? './data';
  await mkdir(dataDir, { recursive: true });
  const store = new BudgetStore(path.join(dataDir, 'budget.sqlite'));
  const server = createServer(store, {
    ingressOnly: process.env.INGRESS_ONLY === 'true',
    ingressAccess: process.env.INGRESS_ACCESS ?? 'all',
    extraHosts: process.env.ALLOWED_HOSTS ?? '',
  });
  server.listen(Number(process.env.PORT ?? 8099), process.env.HOST ?? '127.0.0.1', () =>
    console.log('HA Smart Budget ready'),
  );
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () =>
      server.close(() => {
        store.close();
        process.exit(0);
      }),
    );
}
