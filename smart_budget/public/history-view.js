import {
  historyMetrics,
  historyRows,
  historyValues,
  monthsInYear,
  monthLabel,
  selectedPeriods,
  seriesIndex,
} from './history-data.js';

const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const currency = new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK' });
const kr = (cents) => currency.format(cents / 100);
const lightColors = [
  '#176a55',
  '#285cc4',
  '#a14798',
  '#b76513',
  '#c13849',
  '#7356b5',
  '#067887',
  '#765a36',
];
const darkColors = [
  '#71d5ae',
  '#83b1ff',
  '#ed9be0',
  '#ffbf74',
  '#ff8e9b',
  '#baa4ff',
  '#65d8e6',
  '#dfbd95',
];
const loadChart = async () => {
  await import('./vendor/chartjs/chart.umd.min.js');
  return globalThis.Chart;
};

export class HistoryView {
  constructor({ request, chartLoader = loadChart }) {
    this.request = request;
    this.chartLoader = chartLoader;
    this.selection = null;
    this.selectedItems = new Set();
    this.metric = 'amount';
    this.requestId = 0;
    this.drawId = 0;
  }
  unmount() {
    ++this.requestId;
    ++this.drawId;
    this.chart?.destroy();
    this.chart = null;
    this.observer?.disconnect();
    this.root = null;
  }
  async mount(root) {
    this.unmount();
    this.root = root;
    const requestId = this.requestId;
    root.innerHTML = '<p class="muted" role="status">Henter historik…</p>';
    try {
      const { months } = await this.request('history');
      if (requestId !== this.requestId) return;
      this.available = new Set(months);
      this.years = [...new Set(months.map((month) => month.slice(0, 4)))].sort();
      if (
        this.selection === null ||
        (this.selection.size &&
          ![...this.selection].some((month) => this.years.includes(month.slice(0, 4))))
      )
        this.selection = new Set(this.years.length ? monthsInYear(this.years.at(-1)) : []);
      this.shell();
      const view = root.ownerDocument?.defaultView;
      if (view?.MutationObserver) {
        this.observer = new view.MutationObserver(() => void this.draw());
        this.observer.observe(root.ownerDocument.documentElement, {
          attributes: true,
          attributeFilter: ['data-theme'],
        });
      }
      await this.refresh();
    } catch (error) {
      if (requestId === this.requestId) {
        root.innerHTML = `<p class="error" role="alert">${esc(error.message)}</p><button type="button" data-history-retry>Prøv igen</button>`;
        root
          .querySelector('[data-history-retry]')
          ?.addEventListener('click', () => void this.mount(root));
      }
    }
  }
  shell() {
    this.root.innerHTML = `<div class="panel"><div class="panel-heading"><div><h2>Historik</h2><p>Følg udgifternes udvikling på tværs af gemte måneder og år.</p></div></div>
      <div class="history-controls">
        <label>Vis beløb<select id="history-metric">${Object.entries(historyMetrics)
          .map(
            ([key, label]) =>
              `<option value="${key}" ${this.metric === key ? 'selected' : ''}>${label}</option>`,
          )
          .join('')}</select></label>
        <p id="history-metric-note" class="muted"></p>
        <details class="history-periods" open><summary>Vælg måneder og hele år</summary>
          ${
            this.years.length
              ? this.years
                  .map(
                    (
                      year,
                    ) => `<fieldset class="history-year"><legend><label><input type="checkbox" data-history-year="${year}" aria-label="Hele ${year}">Hele ${year}</label></legend>
            <div class="history-months">${monthsInYear(year)
              .map(
                (month) =>
                  `<label class="${this.available.has(month) ? '' : 'history-unsaved'}"><input type="checkbox" data-history-month="${month}" aria-label="${esc(monthLabel(month))}">${esc(monthLabel(month).replace(/\s*\d{4}$/, ''))}${this.available.has(month) ? '' : '<span class="sr-only"> · ikke gemt</span>'}</label>`,
              )
              .join('')}</div></fieldset>`,
                  )
                  .join('')
              : '<p>Der er endnu ingen gemte måneder at vise.</p>'
          }
        </details><p class="muted">Måneder uden gemte data vises uden værdier. En post, der mangler i en gemt måned, vises som et hul og ikke som 0 kr.</p>
        <p id="history-status" role="status"></p>
      </div>
      <ul id="history-legend" class="history-legend" aria-label="Valgte udgifter"></ul>
      <div class="history-chart-wrap"><canvas id="history-chart" role="img" aria-label="Udgifternes udvikling" aria-describedby="history-table-caption" hidden>Grafens værdier findes i tabellen nedenfor.</canvas><p id="history-chart-message" class="muted"></p></div>
      <div id="history-table"></div></div>`;
    this.root.querySelector('#history-metric').addEventListener('change', (event) => {
      this.metric = event.target.value;
      this.renderResults();
    });
    this.root.querySelectorAll('[data-history-month]').forEach((input) =>
      input.addEventListener('change', () => {
        input.checked
          ? this.selection.add(input.dataset.historyMonth)
          : this.selection.delete(input.dataset.historyMonth);
        this.updateChecks();
        void this.refresh();
      }),
    );
    this.root.querySelectorAll('[data-history-year]').forEach((input) =>
      input.addEventListener('change', () => {
        for (const month of monthsInYear(input.dataset.historyYear))
          input.checked ? this.selection.add(month) : this.selection.delete(month);
        this.updateChecks();
        void this.refresh();
      }),
    );
    this.updateChecks();
  }
  updateChecks() {
    this.root.querySelectorAll('[data-history-month]').forEach((input) => {
      input.checked = this.selection.has(input.dataset.historyMonth);
    });
    this.root.querySelectorAll('[data-history-year]').forEach((input) => {
      const count = monthsInYear(input.dataset.historyYear).filter((month) =>
        this.selection.has(month),
      ).length;
      input.checked = count === 12;
      input.indeterminate = count > 0 && count < 12;
    });
  }
  async refresh() {
    const requestId = ++this.requestId;
    const months = selectedPeriods(this.selection);
    this.records = [];
    this.rows = [];
    this.renderResults('Henter historik…');
    const records = [];
    try {
      // Fetch years in bounded batches; users can still select any number of months/years.
      for (let i = 0; i < months.length; i += 12) {
        const data = await this.request('history?months=' + months.slice(i, i + 12).join(','));
        if (requestId !== this.requestId || !this.root) return;
        records.push(...data.months);
      }
      this.records = records;
      this.rows = historyRows(records);
      this.renderResults();
    } catch (error) {
      if (requestId === this.requestId && this.root) {
        this.renderResults(error.message);
        const status = this.root.querySelector('#history-status');
        status.setAttribute('role', 'alert');
        const button = this.root.ownerDocument.createElement('button');
        button.textContent = 'Prøv igen';
        button.type = 'button';
        button.addEventListener('click', () => void this.refresh());
        status.append(' ', button);
      }
    }
  }
  renderResults(message = '') {
    if (!this.root) return;
    this.chart?.destroy();
    this.chart = null;
    ++this.drawId;
    const months = selectedPeriods(this.selection);
    const rows = this.rows ?? [];
    const status = this.root.querySelector('#history-status');
    status.setAttribute('role', 'status');
    status.textContent =
      message || `${months.length} valgte måneder · ${rows.length} udgiftsposter`;
    this.root.querySelector('#history-metric-note').textContent =
      this.metric === 'amount'
        ? 'Postens fulde beløb, uanset betalingsinterval.'
        : 'Månedens budgetbeløb efter postens fordelingsmetode. Beløbene er budgettal, ikke faktiske bankbetalinger.';
    const byMonth = new Map((this.records ?? []).map((record) => [record.month, record]));
    this.root.querySelector('#history-table').innerHTML =
      `<div class="table-scroll"><table class="history-table"><caption id="history-table-caption">Udgiftsposter og gemte værdier i de valgte måneder</caption><thead><tr><th>Vis</th><th>Post</th><th>Konto (senest)</th>${months.map((month) => `<th class="num">${esc(monthLabel(month))}</th>`).join('')}</tr></thead><tbody>${rows
        .map(
          (row) =>
            `<tr><td><input type="checkbox" data-history-item="${esc(row.id)}" aria-label="Vis ${esc(row.name)} (${esc(row.accountName)}) i grafen" ${this.selectedItems.has(row.id) ? 'checked' : ''}></td><td><span class="history-color history-color-${seriesIndex(row.id)}" aria-hidden="true"></span>${esc(row.name)}</td><td>${esc(row.accountName)}</td>${months
              .map((month) => {
                const point = row.points.get(month);
                return `<td class="num">${point ? esc(kr(point[this.metric])) : `<span aria-label="${byMonth.get(month)?.saved ? 'Posten findes ikke i måneden' : 'Måneden er ikke gemt'}">—</span>`}</td>`;
              })
              .join('')}</tr>`,
        )
        .join(
          '',
        )}</tbody></table></div>${!rows.length ? `<p class="history-empty muted">${months.length ? 'Ingen udgiftsposter i de valgte gemte måneder.' : 'Vælg måneder eller hele år ovenfor.'}</p>` : ''}`;
    this.root.querySelectorAll('[data-history-item]').forEach((input) =>
      input.addEventListener('change', () => {
        input.checked
          ? this.selectedItems.add(input.dataset.historyItem)
          : this.selectedItems.delete(input.dataset.historyItem);
        void this.draw();
      }),
    );
    void this.draw(message);
  }
  async draw(message = '') {
    const drawId = ++this.drawId;
    this.chart?.destroy();
    this.chart = null;
    if (!this.root) return;
    const canvas = this.root.querySelector('#history-chart');
    const notice = this.root.querySelector('#history-chart-message');
    const rows = (this.rows ?? []).filter((row) => this.selectedItems.has(row.id));
    const months = selectedPeriods(this.selection);
    canvas.hidden = true;
    notice.hidden = false;
    notice.textContent =
      message ||
      (rows.length
        ? 'Henter graf…'
        : 'Vælg en eller flere udgifter i tabellen for at vise grafen.');
    this.root.querySelector('#history-legend').innerHTML = rows
      .map(
        (row) =>
          `<li><span class="history-color history-color-${seriesIndex(row.id)}" aria-hidden="true"></span>${esc(row.name)}</li>`,
      )
      .join('');
    if (message || !rows.length || !months.length) return;
    try {
      const Chart = await this.chartLoader();
      if (drawId !== this.drawId || !this.root) return;
      const view = this.root.ownerDocument.defaultView;
      const style = view.getComputedStyle(this.root);
      const colors =
        this.root.ownerDocument.documentElement.dataset.theme === 'dark' ? darkColors : lightColors;
      const metric = this.metric;
      const monthRecords = new Map(this.records.map((record) => [record.month, record]));
      canvas.hidden = false;
      notice.hidden = true;
      canvas.setAttribute(
        'aria-label',
        `${historyMetrics[metric]} over ${months.length} måneder: ${rows.map((row) => row.name).join(', ')}. Alle værdier findes i tabellen.`,
      );
      this.chart = new Chart(canvas, {
        type: 'line',
        data: {
          labels: months.map(monthLabel),
          datasets: rows.map((row) => ({
            label: row.name,
            data: historyValues(row, months, metric).map((value) =>
              value === null ? null : value / 100,
            ),
            borderColor: colors[seriesIndex(row.id)],
            backgroundColor: colors[seriesIndex(row.id)],
            pointStyle: ['circle', 'triangle', 'rectRot'][seriesIndex(row.id) % 3],
            borderWidth: 2,
            pointRadius: 3,
            tension: 0,
            spanGaps: false,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          locale: 'da-DK',
          animation: view.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ? false
            : { duration: 180 },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: (context) => {
                  const point = rows[context.datasetIndex].points.get(months[context.dataIndex]);
                  return point ? `${point.name}: ${kr(point[metric])}` : '';
                },
                afterLabel: (context) =>
                  monthRecords.get(months[context.dataIndex]).closed
                    ? 'Afsluttet måned'
                    : 'Åben måned',
              },
            },
          },
          scales: {
            x: {
              ticks: { color: style.color, maxRotation: 45, maxTicksLimit: 12 },
              grid: { color: style.getPropertyValue('--line') },
            },
            y: {
              beginAtZero: true,
              ticks: { color: style.color, callback: (value) => currency.format(value) },
              grid: { color: style.getPropertyValue('--line') },
            },
          },
        },
      });
    } catch {
      if (drawId === this.drawId && this.root) {
        canvas.hidden = true;
        notice.hidden = false;
        notice.textContent =
          'Grafen kunne ikke indlæses. Alle værdier kan stadig læses i tabellen.';
      }
    }
  }
}
