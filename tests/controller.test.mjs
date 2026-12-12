// Controller integration using a small DOM adapter, not a browser/layout test.
// This exercises actual app.js events and state transitions without dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { freshState, encodeHash, decodeHash } from '../js/model/state.js';

test('UI controller integration (DOM adapter; no layout assertions)', async t => {
  const elements = new Map(), savedGlobals = new Map(), storage = new Map();
  const context = new Proxy({ measureText: text => ({ width: text.length * 6 }) }, { get: (object, key) => key in object ? object[key] : () => {} });
  const tool = { value: 'point' };
  class Element {
    constructor(id = '') { this.id = id; this.value = ''; this.hidden = false; this.checked = false; this.disabled = false; this.textContent = ''; this.handlers = new Map(); this.attributes = new Map(); this.classes = new Set(); this.classList = { toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name) }; }
    set innerHTML(html) { this.html = html; register(html); }
    get innerHTML() { return this.html || ''; }
    append() {}
    addEventListener(type, callback) { this.handlers.set(type, [...(this.handlers.get(type) || []), callback]); }
    async fire(type, properties = {}) { for (const callback of this.handlers.get(type) || []) await callback({ target: this, preventDefault() {}, ...properties }); }
    setAttribute(key, value) { this.attributes.set(key, value); }
    getContext() { return context; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 672 }; }
    focus() {}
    select() {}
    click() { return this.fire('click'); }
    scrollIntoView() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
    checkValidity() { return true; }
  }
  function register(html) {
    for (const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)) {
      if (elements.has(match[1])) continue;
      const el = new Element(match[1]); el.hidden = /\shidden(?:[\s>])/.test(match[0]);
      el.checked = /\schecked(?:[\s>])/.test(match[0]); elements.set(el.id, el);
    }
  }
  register(await readFile(new URL('../index.html', import.meta.url), 'utf8'));
  const element = id => { assert.ok(elements.has(id), `Missing element ${id}`); return elements.get(id); };
  element('map').width = 960; element('map').height = 672;
  const windowAdapter = new Element();
  const locationAdapter = { hash: '', href: 'https://local.invalid/nested/waterreach/' };
  windowAdapter.history = { replaceState: (_, __, hash) => { locationAdapter.hash = hash; } };
  windowAdapter.print = () => {};
  const globals = {
    document: { getElementById: id => element(id), createElement: () => new Element(), querySelector: () => tool },
    window: windowAdapter, location: locationAdapter,
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    navigator: { onLine: false }, requestAnimationFrame: callback => setImmediate(callback)
  };
  for (const [key, value] of Object.entries(globals)) { savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }); }
  const current = () => JSON.parse(storage.get('waterreach-plan-v1'));
  try {
    await import('../js/app.js');
    await t.test('Initial controller renders synthetic labels, population and unstable point', () => {
      assert.match(element('map-summary').textContent, /Synthetic sample district/);
      assert.match(element('map-meta').textContent, /10,161 residents/);
      assert.match(element('point-rows').innerHTML, /Unstable/);
      assert.deepEqual(current(), freshState());
    });
    await t.test('Keyboard toggles a point and Undo restores it', async () => {
      await element('map').fire('keydown', { key: 'Enter' });
      assert.equal(current().points.length, 4);
      await element('map').fire('keydown', { key: ' ' });
      assert.equal(current().points.length, 3);
      await element('undo').click(); assert.equal(current().points.length, 4);
    });
    await t.test('Closing a cell with a water point removes it and explains why', async () => {
      tool.value = 'block';
      await element('map').fire('keydown', { key: 'Enter' });
      assert.equal(current().points.length, 3);
      assert.match(element('notice').textContent, /removed because its cell is blocked/);
      await element('undo').click(); assert.equal(current().points.length, 4);
      tool.value = 'point';
    });
    await t.test('At least 20 parameter changes can be undone', async () => {
      await element('reset').click();
      for (let i = 0; i < 25; i++) { element('param-target').value = i % 2 ? '30' : '35'; await element('param-target').fire('change'); }
      for (let i = 0; i < 25; i++) await element('undo').click();
      assert.deepEqual(current(), freshState());
    });
    await t.test('Hash changes load an empty plan with explicit zero-service UI', async () => {
      const empty = freshState(); empty.points = [];
      locationAdapter.hash = encodeHash(empty); await windowAdapter.fire('hashchange');
      assert.equal(current().points.length, 0);
      assert.match(element('meaning').textContent, /No water points – add one/);
      assert.match(element('kpis').innerHTML, /Not served/);
    });
    await t.test('Offline suggestions use cooperative fallback, preview and accept', async () => {
      await element('reset').click(); await element('suggest-one').click();
      for (let i = 0; i < 1000 && element('proposal').hidden; i++) await new Promise(resolve => setImmediate(resolve));
      assert.equal(element('proposal').hidden, false);
      assert.match(element('proposal-text').textContent, /P4 at \(26, 12\) with 3 taps/);
      assert.equal(current().points.length, 3);
      assert.match(element('kpis').innerHTML, /Before:/);
      await element('accept').click();
      assert.equal(current().points.length, 4);
      assert.deepEqual(decodeHash(locationAdapter.hash), current());
    });
    await t.test('Import rejects malformed plans without changing current state', async () => {
      const before = current(); element('import-file').files = [{ size: 4, text: async () => '{bad' }];
      await element('import-file').fire('change');
      assert.match(element('notice').textContent, /Import failed/); assert.deepEqual(current(), before);
    });
    await t.test('JSON import recalculates and share link remains subpath-safe', async () => {
      element('import-file').files = [{ size: 500, text: async () => JSON.stringify(freshState()) }];
      await element('import-file').fire('change'); assert.deepEqual(current(), freshState());
      await element('share').click();
      assert.match(element('share-url').value, /^https:\/\/local\.invalid\/nested\/waterreach\/#wr=/);
      assert.deepEqual(decodeHash(new URL(element('share-url').value).hash), freshState());
    });
  } finally {
    for (const [key, descriptor] of savedGlobals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
  }
});
