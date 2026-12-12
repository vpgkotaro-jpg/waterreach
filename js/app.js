import { generateDistrict, isWalkable } from './model/district.js';
import { DEFAULTS, freshState, validateState, encodeHash, decodeHash, nextPointId } from './model/state.js';
import { analyze, planJSON } from './model/analysis.js';
import { suggestPoints } from './model/greedy.js';
import { renderMap, legendHTML } from './map.js';

const $ = id => document.getElementById(id), grid = generateDistrict(), storageKey = 'waterreach-plan-v1';
let state = freshState(), result, selected = null, cursor = 14 * grid.width + 16, pending = null;
let history = [], worker = null, generation = 0, startupNotice = '';
const layers = { heat: true, population: false, elevation: false, catchments: true };
const fmt = (n, digits = 1) => Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : 'Unreachable';
const integer = n => fmt(n, 0);
const notice = (text, error = false) => { $('notice').textContent = text; $('notice').classList.toggle('error', error); };

try {
  if (location.hash) { state = decodeHash(location.hash); startupNotice = 'Shared plan loaded. You can edit it or export a copy.'; }
  else { const saved = localStorage.getItem(storageKey); if (saved) { state = validateState(JSON.parse(saved)); startupNotice = 'Your saved plan has been restored on this device.'; } }
} catch (error) { startupNotice = `${error.message} The synthetic sample is shown.`; }

const definitions = [
  ['litres', 'Daily water demand', 3, 20, 1, 'L/person/day', '3 L: drinking-water minimum commonly used in Japanese preparedness guidance. Replace with your local plan’s figure.'],
  ['carry', 'Carry capacity', 2, 30, 1, 'L/trip'],
  ['load', 'Loaded walking speed', .3, 1, .05, '× unloaded'],
  ['target', 'Round-trip target', 5, 90, 5, 'min'],
  ['hours', 'Open each day', 1, 24, 1, 'h/day'],
  ['waitTarget', 'Mean-wait target', 1, 30, 1, 'min'],
  ['flow', 'Flow per tap', 1, 30, 1, 'L/min'],
  ['handling', 'Handling per trip', 0, 120, 5, 's']
];
const paramValue = (key, value, unit) => `${fmt(value, key === 'load' ? 2 : 0)} ${unit}`;
for (const [key, label, min, max, step, unit, help] of definitions) {
  const element = document.createElement('div'); element.className = `parameter${help ? ' wide' : ''}`;
  element.innerHTML = `<div class="parameter-label"><label for="param-${key}">${label}</label><output for="param-${key}" id="value-${key}"></output></div><input type="range" id="param-${key}" min="${min}" max="${max}" step="${step}"${help ? ` aria-describedby="help-${key}"` : ''}>${help ? `<p class="field-note" id="help-${key}">${help}</p>` : ''}`;
  $('parameters').append(element);
  $(`param-${key}`).addEventListener('input', event => { $(`value-${key}`).textContent = paramValue(key, Number(event.target.value), unit); event.target.setAttribute('aria-valuetext', paramValue(key, Number(event.target.value), unit)); });
  $(`param-${key}`).addEventListener('change', event => mutate(s => { s.params[key] = Number(event.target.value); }, `${label} updated.`));
}
const household = document.createElement('div'); household.className = 'parameter wide number-parameter';
household.innerHTML = '<label for="household">Household size</label><input id="household" type="number" min="1" max="10" step="0.1" required><span>people/household</span>';
$('parameters').append(household);
$('household').addEventListener('change', event => {
  if (!event.target.checkValidity()) { event.target.reportValidity(); syncParameters(); return; }
  mutate(s => { s.params.household = Number(event.target.value); }, 'Household size updated.');
});
$('slow').addEventListener('change', event => mutate(s => { s.params.slow = event.target.checked; }, 'Slow walker comparison updated.'));

function syncParameters() {
  for (const [key, , , , , unit] of definitions) {
    $(`param-${key}`).value = state.params[key];
    $(`value-${key}`).textContent = paramValue(key, state.params[key], unit);
    $(`param-${key}`).setAttribute('aria-valuetext', paramValue(key, state.params[key], unit));
  }
  $('household').value = state.params.household; $('slow').checked = state.params.slow;
}
function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); $('save-status').textContent = 'Changes are saved on this device.'; }
  catch { $('save-status').textContent = 'Device storage is unavailable. Export your plan to keep it.'; }
  try { window.history.replaceState(null, '', encodeHash(state)); }
  catch { $('save-status').textContent += ' Use Export plan if sharing is unavailable.'; }
}
function stopPlanning() {
  generation++; worker?.terminate(); worker = null;
  $('planning-status').hidden = true; $('suggest-one').disabled = false; $('suggest-many').disabled = false;
}
function mutate(change, message) {
  stopPlanning(); pending = null;
  const next = structuredClone(state); change(next);
  try { const valid = validateState(next); history.push(structuredClone(state)); if (history.length > 50) history.shift(); state = valid; }
  catch (error) { notice(error.message, true); render(); return; }
  if (!state.points.some(p => p.id === selected)) selected = null;
  result = analyze(grid, state); persist(); syncParameters(); render(); notice(message);
}

function draw() { renderMap($('map'), grid, state, result, { layers, cursor, selected, pending }); }
function updateCursor() {
  const c = grid.cells[cursor], owner = result.owners[cursor];
  const cellState = state.blocked.includes(cursor) ? 'closed' : c.type;
  $('cursor-info').textContent = `Cell (${c.x + 1}, ${c.y + 1}) · ${cellState} · ${c.population} people · elevation ${fmt(c.elevation)} m · ${owner >= 0 ? `${state.points[owner].id}, ${fmt(result.times[cursor])} min round trip` : 'no reachable water point'}.`;
}
function kpi(label, value, note = '', before = null, className = '') {
  return `<div class="kpi ${className}"><label>${label}</label>${before === null ? '' : `<span class="before">Before: ${before}</span>`}<strong>${value}</strong><small>${note}</small></div>`;
}
function renderKPIs() {
  const before = result.kpis, after = pending?.result.kpis, k = after || before;
  const b = fn => after ? fn(before) : null;
  const minutes = key => k => Number.isFinite(k[key]) ? `${fmt(k[key])} min` : 'Unreachable';
  const daily = k => !k.reachablePopulation ? 'Not served' : Number.isFinite(k.totalHours) ? `${fmt(k.totalHours)} h/day` : 'Unbounded';
  $('kpis').innerHTML = [
    kpi('Population within target', `${fmt(k.coverage)}%`, `≤ ${state.params.target} min round trip`, b(k => `${fmt(k.coverage)}%`), 'feature'),
    kpi('Mean round trip', minutes('mean')(k), 'Population-weighted · reachable only', b(minutes('mean'))),
    kpi('90th percentile', minutes('p90')(k), '90% of reachable people walk this or less', b(minutes('p90'))),
    kpi('Worst populated cell', minutes('worstMinutes')(k), k.worstCell === null ? 'No reachable populated cell' : `Cell (${grid.cells[k.worstCell].x + 1}, ${grid.cells[k.worstCell].y + 1}) · reachable only`, b(minutes('worstMinutes'))),
    kpi('Walking + queueing', daily(k), `Person-hours${k.cutOff ? ' · reachable subtotal only' : ''} · 1 collector/trip`, b(daily)),
    kpi('Unstable water points', `${k.unstablePoints} points`, 'Arrival rate meets or exceeds capacity', b(k => `${k.unstablePoints} points`), k.unstablePoints ? 'alert' : ''),
    kpi('Cut off from water', `${integer(k.cutOff)} people`, 'Included in coverage; excluded from means', b(k => `${integer(k.cutOff)} people`), k.cutOff ? 'alert' : ''),
    ...(state.params.slow ? [kpi('Slow walkers within target', `${fmt(k.slowCoverage)}%`, `60% speed · ${fmt(k.coverage - k.slowCoverage)} percentage-point gap`, b(k => `${fmt(k.slowCoverage)}%`), 'feature')] : [kpi('Water network', `${(pending?.state || state).points.length} points`, `${(pending?.state || state).points.reduce((sum, p) => sum + p.taps, 0)} taps in total`, b(() => `${state.points.length} points`))])
  ].join('');
  $('scenario-label').textContent = pending ? 'Before → suggested plan' : 'Current plan';
  $('kpi-context').textContent = `${integer(k.totalPopulation)} residents · ${result.tripsPerHousehold} trips/household/day · ${state.params.litres} L/person/day`;
  if (!state.points.length && !pending) $('meaning').textContent = 'No water points – add one. Every resident is currently cut off from water. Select a walkable cell on the map or use Suggest next point.';
  else {
    const rows = pending?.result.rows || result.rows;
    const short = rows.filter(r => r.taps < r.tapsNeeded).map(r => `${r.id} needs ${r.tapsNeeded} taps (has ${r.taps})`);
    $('meaning').textContent = `${pending ? 'Suggested plan: ' : ''}${fmt(k.coverage)}% of residents can make the round trip within ${state.params.target} min. ${k.cutOff ? `${integer(k.cutOff)} people have no route; the mean excludes them. ` : ''}${k.unstablePoints ? `${k.unstablePoints} water point${k.unstablePoints === 1 ? ' is' : 's are'} unstable, so daily queueing time has no finite estimate. ` : `All queues are stable under evenly spread demand. `}${short.length ? short.join('; ') + ` to meet the ${state.params.waitTarget} min mean-wait target. ` : `Every point meets the ${state.params.waitTarget} min mean-wait target. `}${state.params.slow ? `At 60% walking speed, coverage falls to ${fmt(k.slowCoverage)}%.` : 'Enable the slow walker comparison to explore the access gap.'}`;
  }
}
function render() {
  draw(); updateCursor(); renderKPIs();
  $('legend').innerHTML = legendHTML(layers, state.params.target);
  $('map-meta').textContent = `${integer(result.kpis.totalPopulation)} residents · ${state.points.length} points · ${state.blocked.length} closed cells`;
  $('map-summary').textContent = `Synthetic sample district – not a real place. ${state.points.length} water points. ${fmt(result.kpis.coverage)} percent within ${state.params.target} minutes. ${integer(result.kpis.cutOff)} people cut off. ${result.kpis.unstablePoints} unstable points.`;
  $('map').setAttribute('aria-label', `Synthetic water access map, 40 columns by 28 rows. ${state.points.length} water points. Arrow keys move the cell cursor.`);
  $('undo').disabled = !history.length;
  $('point-rows').innerHTML = result.rows.length ? result.rows.map(r => `<tr><th scope="row"><button data-select="${r.id}" aria-label="Edit ${r.id}, ${r.taps} taps">${r.unstable ? '△ ' : '○ '}${r.id}</button></th><td>${integer(r.people)}</td><td>${fmt(r.lambda)}</td><td>${r.taps}</td><td>${fmt(r.utilisation * 100)}%</td><td class="${r.unstable ? 'unstable' : ''}">${r.unstable ? '△ Unstable — queue grows without bound' : `${fmt(r.waitMinutes)} min`}</td><td>${r.tapsNeeded} taps</td></tr>`).join('') : '<tr><td colspan="7">No water points – add one.</td></tr>';
  $('service-label').textContent = `${fmt(result.serviceSeconds, 0)} s/trip · ${fmt(3600 / result.serviceSeconds)} trips/h/tap`;
  const point = state.points.find(p => p.id === selected);
  $('point-editor').hidden = !point;
  if (point) {
    const row = result.rows.find(r => r.id === selected);
    $('point-title').textContent = `${point.id} · cell (${grid.cells[point.cell].x + 1}, ${grid.cells[point.cell].y + 1})`;
    $('tap-value').textContent = `${point.taps} taps`; $('tap-minus').disabled = point.taps <= 1; $('tap-plus').disabled = point.taps >= 100000;
    $('point-detail').textContent = `${integer(row.people)} assigned people · ${fmt(row.probabilityWait * 100)}% probability of waiting · ${row.tapsNeeded} taps needed for a ${state.params.waitTarget} min mean-wait target.`;
  }
  $('proposal').hidden = !pending;
  if (pending) $('proposal-text').textContent = `${pending.added.map(p => `${p.id} at (${grid.cells[p.cell].x + 1}, ${grid.cells[p.cell].y + 1}) with ${p.taps} taps`).join('; ')}. Dashed markers show proposed locations. KPI cards compare the plans; the table and map heat layer still show the current plan. Existing tap counts are unchanged.`;
}

function interact(cell, keyboard = false) {
  cursor = cell;
  if (!isWalkable(grid, cell)) { notice('River cells are impassable. Choose land or a bridge.', true); draw(); updateCursor(); return; }
  const point = state.points.find(p => p.cell === cell);
  if (document.querySelector('input[name=tool]:checked').value === 'block') {
    const blocked = state.blocked.includes(cell);
    mutate(s => { s.blocked = blocked ? s.blocked.filter(i => i !== cell) : [...s.blocked, cell]; if (!blocked) s.points = s.points.filter(p => p.cell !== cell); }, blocked ? 'Cell reopened. Routes and queues recalculated.' : `Cell closed.${point ? ` ${point.id} was removed because its cell is blocked.` : ''} Routes and queues recalculated.`);
  } else if (point) {
    if (keyboard) mutate(s => { s.points = s.points.filter(p => p.id !== point.id); }, `${point.id} removed. Undo restores the point.`);
    else { selected = point.id; render(); notice(`${point.id} selected. Adjust taps below the map.`); }
  } else if (state.blocked.includes(cell)) { notice('This cell is closed. Use Block / unblock cell to reopen it first.', true); draw(); updateCursor(); }
  else { const id = nextPointId(state.points); selected = id; mutate(s => s.points.push({ id, cell, taps: 3 }), `${id} added with 3 taps. Check capacity in the point table.`); }
}
$('map').addEventListener('click', event => {
  const rect = $('map').getBoundingClientRect();
  const x = Math.min(grid.width - 1, Math.max(0, Math.floor((event.clientX - rect.left) / rect.width * grid.width)));
  const y = Math.min(grid.height - 1, Math.max(0, Math.floor((event.clientY - rect.top) / rect.height * grid.height)));
  interact(y * grid.width + x); $('map').focus({ preventScroll: true });
});
$('map').addEventListener('keydown', event => {
  const { x, y } = grid.cells[cursor]; let next = cursor;
  if (event.key === 'ArrowLeft') next = y * grid.width + Math.max(0, x - 1);
  else if (event.key === 'ArrowRight') next = y * grid.width + Math.min(grid.width - 1, x + 1);
  else if (event.key === 'ArrowUp') next = Math.max(0, y - 1) * grid.width + x;
  else if (event.key === 'ArrowDown') next = Math.min(grid.height - 1, y + 1) * grid.width + x;
  else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); interact(cursor, true); return; }
  else return;
  event.preventDefault(); cursor = next; draw(); updateCursor();
});
for (const [id, key] of [['heat', 'heat'], ['pop', 'population'], ['elevation', 'elevation'], ['catchments', 'catchments']]) $(`layer-${id}`).addEventListener('change', event => { layers[key] = event.target.checked; draw(); $('legend').innerHTML = legendHTML(layers, state.params.target); });
$('point-rows').addEventListener('click', event => { const button = event.target.closest('[data-select]'); if (button) { selected = button.dataset.select; cursor = state.points.find(p => p.id === selected).cell; render(); $('point-title').scrollIntoView({ block: 'nearest' }); $('tap-plus').focus({ preventScroll: true }); } });
for (const [id, delta] of [['tap-minus', -1], ['tap-plus', 1]]) $(id).addEventListener('click', () => mutate(s => { const p = s.points.find(p => p.id === selected); if (p) p.taps += delta; }, 'Tap count updated. Queue estimates recalculated.'));
$('remove-point').addEventListener('click', () => mutate(s => { s.points = s.points.filter(p => p.id !== selected); }, 'Point removed. Undo restores it.'));
$('undo').addEventListener('click', () => { if (!history.length) return; stopPlanning(); pending = null; state = history.pop(); selected = null; result = analyze(grid, state); syncParameters(); persist(); render(); notice('Previous plan restored.'); });
$('reset').addEventListener('click', () => { selected = null; mutate(s => Object.assign(s, freshState()), 'Synthetic sample reset. Undo restores your previous plan.'); });

async function plan(count) {
  stopPlanning(); pending = null; const token = generation;
  $('planning-status').hidden = false; $('progress').value = 0; $('suggest-one').disabled = true; $('suggest-many').disabled = true; render();
  const started = performance.now();
  const progress = value => { if (token === generation) { $('progress').value = value; $('progress-text').textContent = `Checking candidate cells… ${Math.round(value * 100)}%`; } };
  const finish = value => {
    if (token !== generation) return;
    pending = value; const elapsed = performance.now() - started; stopPlanning(); render();
    notice(value.added.length ? `Suggestion ready in ${fmt(elapsed / 1000, 2)} s. Review the before/after KPIs, then accept or discard.` : 'No unused candidate cells remain.');
  };
  const fail = error => { if (token === generation) { stopPlanning(); render(); notice(`Could not complete the suggestion: ${error.message}`, true); } };
  const fallback = async () => {
    try { const value = await suggestPoints(grid, state, count, { onProgress: progress, yieldControl: () => new Promise((resolve, reject) => requestAnimationFrame(() => token === generation ? resolve() : reject(new Error('Cancelled')))) }); finish(value); } catch (error) { fail(error); }
  };
  if (!navigator.onLine) { fallback(); return; }
  try {
    worker = new Worker(new URL('./planner-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { if ('progress' in data) progress(data.progress); else if (data.error) fail(new Error(data.error)); else finish(data.value); };
    worker.onerror = event => { event.preventDefault(); worker?.terminate(); worker = null; if (token === generation) fallback(); };
    worker.postMessage({ grid, state, count });
  } catch { fallback(); }
}
$('suggest-one').addEventListener('click', () => plan(1));
$('suggest-many').addEventListener('click', () => plan(Number($('suggest-count').value)));
$('cancel-planning').addEventListener('click', () => { stopPlanning(); notice('Suggestion cancelled. Your plan is unchanged.'); });
$('accept').addEventListener('click', () => { if (!pending) return; const accepted = pending.state; mutate(s => Object.assign(s, accepted), 'Suggested points and tap counts applied. Undo restores the previous plan.'); });
$('discard').addEventListener('click', () => { pending = null; render(); notice('Suggestion discarded. Your plan is unchanged.'); });

$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([planJSON(state, result)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'waterreach-plan.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  notice('Current accepted plan exported with parameters, points, closures and calculated results.');
});
$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  try { if (file.size > 1_000_000) throw new Error('Plan file is too large (maximum 1 MB).'); const imported = validateState(JSON.parse(await file.text())); mutate(s => Object.assign(s, imported), 'Plan imported. All KPIs were recalculated. Undo restores the previous plan.'); }
  catch (error) { notice(`Import failed: ${error.message}`, true); }
  event.target.value = '';
});
$('share').addEventListener('click', () => { $('share-url').value = new URL(encodeHash(state), location.href).href; $('copy-status').textContent = ''; $('share-dialog').showModal(); $('share-url').select(); });
$('copy-url').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('share-url').value); $('copy-status').textContent = 'Link copied.'; } catch { $('share-url').focus(); $('share-url').select(); $('copy-status').textContent = 'Select and copy the link using your keyboard or touch menu.'; } });
$('share-close').addEventListener('click', () => $('share-dialog').close());
$('about-open').addEventListener('click', () => $('about').showModal());
$('about-close').addEventListener('click', () => $('about').close());
$('print').addEventListener('click', () => { if (pending) { notice('Accept or discard the suggestion before printing a consistent plan summary.', true); return; } window.print(); });
window.addEventListener('beforeprint', () => { if (pending) { pending = null; render(); notice('Suggestion preview cleared for printing. The current accepted plan is shown.'); } });
window.addEventListener('hashchange', () => { if (!location.hash) return; try { const incoming = decodeHash(location.hash); mutate(s => Object.assign(s, incoming), 'Shared plan loaded from the URL.'); } catch (error) { notice(error.message, true); } });
$('defaults-table').innerHTML = '<table><caption>Sample defaults</caption><thead><tr><th>Assumption</th><th>Default</th></tr></thead><tbody>' + definitions.map(([key, label, , , , unit]) => `<tr><td>${label}</td><td>${paramValue(key, DEFAULTS[key], unit)}</td></tr>`).join('') + '<tr><td>Household size</td><td>2.3 people/household</td></tr><tr><td>Slow walker</td><td>Off; comparison uses 0.6× speed</td></tr><tr><td>Grid / cell size</td><td>40 × 28 cells / 50 m</td></tr><tr><td>Initial / manually added point</td><td>3 taps per point; 3 initial points</td></tr><tr><td>Suggestion count / sampling</td><td>1 point / every other walkable cell</td></tr><tr><td>Generator seed</td><td>202612 (dimensionless)</td></tr></tbody></table>';
result = analyze(grid, state); syncParameters(); render(); persist(); if (startupNotice) notice(startupNotice);
