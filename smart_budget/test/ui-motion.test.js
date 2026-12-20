import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// Exercise interruption and fallback behavior without connecting to a budget or database.
function motion({ reduced = false, supported = true } = {}) {
  const animations = [];
  const timers = new Map();
  let nextTimer = 0;
  function element(height = 40) {
    const listeners = new Map();
    return {
      open: false,
      hidden: true,
      dataset: {},
      offsetHeight: 40,
      clientHeight: 38,
      addEventListener(name, callback) {
        listeners.set(name, callback);
      },
      emit(name) {
        let prevented = false;
        listeners.get(name)?.({ preventDefault: () => (prevented = true) });
        return prevented;
      },
      getBoundingClientRect() {
        return { height: this.open ? 240 : height };
      },
      animate: supported
        ? (frames, options) => {
            const animation = {
              frames,
              options,
              canceled: false,
              cancel() {
                this.canceled = true;
              },
              finish() {
                this.onfinish?.();
              },
            };
            animations.push(animation);
            return animation;
          }
        : undefined,
    };
  }
  const toast = element();
  const context = vm.createContext({
    window: { matchMedia: () => ({ matches: reduced }) },
    getComputedStyle: () => ({ opacity: '1', transform: 'none' }),
    $: () => toast,
    setTimeout: (callback) => {
      timers.set(++nextTimer, callback);
      return nextTimer;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  const source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  vm.runInContext(
    'let toastTimer, toastAnimation;\n' +
      source.slice(source.indexOf('const reduceMotion ='), source.indexOf('async function api(')),
    context,
  );
  const details = element();
  const summary = element();
  const content = element();
  return {
    details,
    summary,
    toast,
    animations,
    bind: (menu = false) => context.bindAnimatedDetails(details, summary, content, 200, menu),
    showToast: (message) => context.toast(message, true),
    expireToast: () => {
      const callbacks = [...timers.values()];
      timers.clear();
      callbacks.forEach((callback) => callback());
    },
  };
}

for (const menu of [false, true]) {
  test(`${menu ? 'menu' : 'account panel'} can reverse an unfinished close and honor external closure`, () => {
    const ui = motion();
    ui.bind(menu);
    assert.equal(ui.summary.emit('click'), true);
    assert.equal(ui.details.open, true);
    ui.animations.at(-1).finish();
    ui.summary.emit('click');
    assert.equal(ui.details.open, true, 'Keep content rendered until the closing animation ends');
    assert.equal(ui.details.dataset.closing, 'true');
    const closing = ui.animations.at(-1);
    ui.summary.emit('click');
    assert.equal(closing.canceled, true);
    closing.finish();
    ui.animations.at(-1).finish();
    assert.equal(ui.details.open, true, 'A stale animation cannot close a reopened panel');
    ui.summary.emit('click');
    ui.animations.at(-1).finish();
    assert.equal(ui.details.open, false);
    assert.equal(ui.details.dataset.closing, undefined);
    ui.summary.emit('click');
    const opening = ui.animations.at(-1);
    ui.details.open = false;
    ui.details.emit('toggle');
    opening.finish();
    assert.equal(opening.canceled, true);
    assert.equal(ui.details.open, false, 'Escape/navigation must cancel an opening animation');
  });
}

test('responsive layout can cancel an account animation before restoring its own open state', () => {
  const ui = motion();
  const cancel = ui.bind();
  ui.summary.emit('click');
  const opening = ui.animations.at(-1);
  cancel();
  ui.details.open = false;
  opening.finish();
  assert.equal(ui.details.open, false);
  assert.equal(ui.details.dataset.closing, undefined);
});

for (const options of [{ reduced: true }, { supported: false }]) {
  test(`native details and toast fallback work with ${options.reduced ? 'reduced motion' : 'no animation API'}`, () => {
    const ui = motion(options);
    ui.bind();
    assert.equal(
      ui.summary.emit('click'),
      false,
      'Leave native mouse and keyboard activation intact',
    );
    ui.showToast('Gemt');
    assert.equal(ui.toast.hidden, false);
    ui.expireToast();
    assert.equal(ui.toast.hidden, true);
    assert.equal(ui.animations.length, 0);
  });
}

test('a new saved message survives an interrupted toast exit and expires normally', () => {
  const ui = motion();
  ui.showToast('Første ændring gemt');
  ui.expireToast();
  const exit = ui.animations.at(-1);
  ui.showToast('Næste ændring gemt');
  exit.finish();
  assert.equal(exit.canceled, true);
  assert.equal(ui.toast.hidden, false);
  assert.equal(ui.toast.textContent, 'Næste ændring gemt');
  assert.equal(ui.toast.dataset.kind, 'success');
  ui.expireToast();
  ui.animations.at(-1).finish();
  assert.equal(ui.toast.hidden, true);
});
