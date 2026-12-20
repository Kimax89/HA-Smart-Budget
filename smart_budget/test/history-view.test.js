import test from 'node:test';
import assert from 'node:assert/strict';
import { HistoryView } from '../public/history-view.js';

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};
const item = (id, name, amount, monthlyAmount = amount) => ({
  id,
  name,
  accountName: 'Fælles',
  amount,
  monthlyAmount,
});
const records = new Map([
  [
    '2029-01',
    { month: '2029-01', saved: true, closed: true, items: [item('rent', 'Husleje', 100000)] },
  ],
  [
    '2029-02',
    {
      month: '2029-02',
      saved: true,
      closed: false,
      items: [item('rent', 'Husleje & vand', 110000)],
    },
  ],
  [
    '2030-01',
    {
      month: '2030-01',
      saved: true,
      closed: true,
      items: [
        item('rent', 'Husleje & vand', 120000),
        item('annual', 'Forsikring', 1200000, 100000),
      ],
    },
  ],
  [
    '2030-02',
    {
      month: '2030-02',
      saved: true,
      closed: false,
      items: [item('annual', 'Forsikring', 1200000, 0)],
    },
  ],
]);

// DOM adapter tests actual period/checkbox/chart handlers. The vendored renderer is tested in Chrome.
function harness({ loader } = {}) {
  const charts = [],
    calls = [];
  class Element {
    constructor(doc) {
      this.ownerDocument = doc;
      this.nodes = new Map();
      this.inputs = new Map();
      this.listeners = {};
      this.dataset = {};
      this.html = '';
      this.checked = false;
      this.value = '';
    }
    set innerHTML(value) {
      this.html = value;
      this.inputs.clear();
    }
    get innerHTML() {
      return this.html;
    }
    addEventListener(type, callback) {
      this.listeners[type] = callback;
    }
    emit(type) {
      return this.listeners[type]?.({ target: this });
    }
    setAttribute(name, value) {
      this[name] = value;
    }
    append() {}
    querySelector(selector) {
      if (!this.nodes.has(selector)) this.nodes.set(selector, new Element(this.ownerDocument));
      return this.nodes.get(selector);
    }
    querySelectorAll(selector) {
      const kind = /\[data-history-(month|year|item)\]/.exec(selector)?.[1];
      if (!kind) return [];
      const container = kind === 'item' ? this.querySelector('#history-table') : this;
      return [
        ...container.html.matchAll(
          new RegExp(`<input[^>]*data-history-${kind}="([^"]+)"[^>]*>`, 'g'),
        ),
      ].map((match) => {
        const key = kind + ':' + match[1];
        if (!container.inputs.has(key)) {
          const element = new Element(this.ownerDocument);
          element.dataset['history' + kind[0].toUpperCase() + kind.slice(1)] = match[1];
          element.checked = /\schecked(?:\s|>)/.test(match[0]);
          container.inputs.set(key, element);
        }
        return container.inputs.get(key);
      });
    }
  }
  const doc = {
    documentElement: { dataset: { theme: 'light' } },
    defaultView: {
      getComputedStyle: () => ({ color: '#203d38', getPropertyValue: () => '#dfe6df' }),
      matchMedia: () => ({ matches: true }),
      MutationObserver: class {
        constructor(callback) {
          this.callback = callback;
        }
        observe() {}
        disconnect() {
          this.disconnected = true;
        }
      },
    },
    createElement: () => new Element(doc),
  };
  const root = new Element(doc),
    control = { gate: null };
  const request = async (route) => {
    calls.push(route);
    if (route === 'history') return { months: [...records.keys()] };
    const months = route.split('=')[1].split(',');
    assert.ok(months.length <= 12);
    const response = {
      months: months.map(
        (month) => records.get(month) ?? { month, saved: false, closed: false, items: [] },
      ),
    };
    if (control.gate) {
      const gate = control.gate;
      control.gate = null;
      await gate;
    }
    return response;
  };
  class Chart {
    constructor(canvas, config) {
      this.canvas = canvas;
      this.config = config;
      charts.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  const view = new HistoryView({ request, chartLoader: loader ?? (async () => Chart) });
  const input = (kind, value) =>
    root
      .querySelectorAll(`[data-history-${kind}]`)
      .find(
        (element) => element.dataset['history' + kind[0].toUpperCase() + kind.slice(1)] === value,
      );
  const toggle = async (kind, value, checked) => {
    const element = input(kind, value);
    assert.ok(element);
    element.checked = checked;
    element.emit('change');
    await settle();
  };
  return { root, doc, view, charts, calls, control, input, toggle };
}

test('history period handlers select full years and individual same-month comparisons; both metrics feed Chart.js and table', async () => {
  const ui = harness();
  await ui.view.mount(ui.root);
  await settle();
  assert.equal(ui.view.selection.size, 12);
  assert.equal(ui.input('year', '2030').checked, true);
  await ui.toggle('item', 'annual', true);
  assert.deepEqual(ui.charts.at(-1).config.data.datasets[0].data.slice(0, 3), [12000, 12000, null]);
  assert.equal(ui.charts.at(-1).config.data.datasets[0].spanGaps, false);
  const metric = ui.root.querySelector('#history-metric');
  metric.value = 'monthlyAmount';
  metric.emit('change');
  await settle();
  assert.deepEqual(ui.charts.at(-1).config.data.datasets[0].data.slice(0, 3), [1000, 0, null]);
  assert.match(ui.root.querySelector('#history-table').innerHTML, /0,00/);
  assert.equal(
    ui.charts.at(-1).config.options.animation,
    false,
    'Reduced motion disables graph animation',
  );
  await ui.toggle('year', '2029', true);
  assert.equal(ui.view.selection.size, 24);
  await ui.toggle('year', '2030', false);
  await ui.toggle('year', '2029', false);
  assert.equal(ui.view.selection.size, 0);
  await ui.toggle('month', '2029-01', true);
  await ui.toggle('month', '2030-01', true);
  assert.equal(ui.input('year', '2029').indeterminate, true);
  await ui.toggle('item', 'rent', true);
  const series = ui.charts
    .at(-1)
    .config.data.datasets.find((series) => series.label === 'Husleje & vand');
  assert.deepEqual(series.data, [1000, 1200]);
  assert.equal(ui.charts.at(-1).config.data.labels.length, 2);
  assert.ok(ui.calls.filter((call) => call.startsWith('history?')).length > 1);
  ui.view.unmount();
  assert.equal(ui.charts.at(-1).destroyed, true);
});

test('history ignores late period responses and never paints a graph after leaving the view', async () => {
  let release;
  const ui = harness();
  await ui.view.mount(ui.root);
  await settle();
  ui.control.gate = new Promise((resolve) => (release = resolve));
  const first = ui.input('month', '2030-01');
  first.checked = false;
  first.emit('change');
  const second = ui.input('month', '2030-02');
  second.checked = false;
  second.emit('change');
  await settle();
  release();
  await settle();
  assert.ok(ui.view.records.every((record) => !['2030-01', '2030-02'].includes(record.month)));
  assert.equal(ui.root.querySelector('#history-table').innerHTML.includes('Forsikring'), false);
  ui.view.unmount();
  let complete;
  const lazy = harness({ loader: () => new Promise((resolve) => (complete = resolve)) });
  await lazy.view.mount(lazy.root);
  await lazy.toggle('item', 'annual', true);
  lazy.view.unmount();
  let painted = false;
  complete(
    class {
      constructor() {
        painted = true;
      }
    },
  );
  await settle();
  assert.equal(painted, false);
});

test('history keeps data readable if Chart.js cannot load and escapes historical names', async () => {
  const ui = harness({
    loader: async () => {
      throw new Error('offline');
    },
  });
  await ui.view.mount(ui.root);
  await ui.toggle('item', 'annual', true);
  assert.match(ui.root.querySelector('#history-chart-message').textContent, /kunne ikke indlæses/);
  assert.match(ui.root.querySelector('#history-table').innerHTML, /Forsikring/);
  ui.view.rows[0].name = '<img src=x onerror=alert(1)>';
  ui.view.renderResults();
  await settle();
  assert.ok(!ui.root.querySelector('#history-table').innerHTML.includes('<img src=x'));
  assert.match(ui.root.querySelector('#history-table').innerHTML, /&lt;img/);
  ui.view.unmount();
});
