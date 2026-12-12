const heatColors = ['#d5ebe8', '#a7d2d3', '#70a9be', '#e5c584', '#cb977b'];
const catchmentColors = ['#135776', '#743e78', '#765319', '#216346', '#9b3c3c', '#374c91', '#5a626a'];
export function renderMap(canvas, grid, state, result, { layers, cursor, selected, pending }) {
  const ctx = canvas.getContext('2d'), size = canvas.width / grid.width;
  const closed = new Set(state.blocked), target = state.params.target;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < grid.cells.length; i++) {
    const cell = grid.cells[i], x = cell.x * size, y = cell.y * size;
    let fill = cell.type === 'road' ? '#eff3ed' : '#e0e9df';
    if (layers.elevation) { const l = 94 - cell.elevation / 2.8; fill = `hsl(100 15% ${l}%)`; }
    if (layers.heat) { const t = result.times[i]; fill = Number.isFinite(t) ? heatColors[Math.min(4, Math.floor(t / target * 3))] : '#c4c9cd'; }
    if (cell.type === 'river') fill = '#8ebdce';
    if (cell.type === 'bridge') fill = '#e9e3cd';
    ctx.fillStyle = fill; ctx.fillRect(x, y, size + .3, size + .3);
    if (cell.type === 'river') {
      ctx.strokeStyle = '#568da5'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 7, y + 6); ctx.bezierCurveTo(x + 3, y + 12, x + 12, y + 14, x + 7, y + 20); ctx.stroke();
      continue;
    }
    // A fine street lattice preserves the grid's scale without suggesting real streets.
    ctx.strokeStyle = '#ffffff38'; ctx.lineWidth = .6; ctx.strokeRect(x, y, size, size);
    if (cell.type === 'road') { ctx.fillStyle = '#ffffff3d'; ctx.fillRect(x + size * .36, y, size * .28, size); }
    if (layers.elevation) {
      const east = grid.cells[i + 1], south = grid.cells[i + grid.width];
      ctx.strokeStyle = '#314f4266'; ctx.lineWidth = 1;
      if (east && east.y === cell.y && Math.floor(east.elevation / 10) !== Math.floor(cell.elevation / 10)) { ctx.beginPath(); ctx.moveTo(x + size, y); ctx.lineTo(x + size, y + size); ctx.stroke(); }
      if (south && Math.floor(south.elevation / 10) !== Math.floor(cell.elevation / 10)) { ctx.beginPath(); ctx.moveTo(x, y + size); ctx.lineTo(x + size, y + size); ctx.stroke(); }
    }
    if (layers.heat && (result.times[i] > target)) {
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip(); ctx.strokeStyle = '#4c505a88'; ctx.lineWidth = .9;
      for (let k = -size; k < size * 2; k += 8) { ctx.beginPath(); ctx.moveTo(x + k, y); ctx.lineTo(x + k + size, y + size); ctx.stroke(); }
      ctx.restore();
    }
    if (layers.population && cell.population) { const width = 3 + Math.sqrt(cell.population) * 2; ctx.fillStyle = '#173e50bb'; ctx.fillRect(x + (size - width) / 2, y + (size - width) / 2, width, width); }
    if (closed.has(i)) { ctx.fillStyle = '#485563'; ctx.fillRect(x, y, size, size); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + size - 6, y + size - 6); ctx.moveTo(x + size - 6, y + 6); ctx.lineTo(x + 6, y + size - 6); ctx.stroke(); }
  }
  if (layers.catchments) for (let i = 0; i < grid.cells.length; i++) {
    const owner = result.owners[i]; if (owner < 0) continue;
    const { x, y } = grid.cells[i]; ctx.strokeStyle = catchmentColors[owner % catchmentColors.length]; ctx.lineWidth = 2;
    if (x + 1 < grid.width && result.owners[i + 1] >= 0 && result.owners[i + 1] !== owner) { ctx.beginPath(); ctx.moveTo((x + 1) * size, y * size); ctx.lineTo((x + 1) * size, (y + 1) * size); ctx.stroke(); }
    if (y + 1 < grid.height && result.owners[i + grid.width] >= 0 && result.owners[i + grid.width] !== owner) { ctx.beginPath(); ctx.moveTo(x * size, (y + 1) * size); ctx.lineTo((x + 1) * size, (y + 1) * size); ctx.stroke(); }
  }
  const drawPoint = (point, ghost = false) => {
    const cell = grid.cells[point.cell], x = (cell.x + .5) * size, y = (cell.y + .5) * size;
    const unstable = !ghost && result.rows.find(row => row.id === point.id)?.unstable;
    ctx.save(); ctx.fillStyle = ghost ? '#fff' : '#123f56'; ctx.strokeStyle = selected === point.id ? '#a33f04' : '#fff'; ctx.lineWidth = selected === point.id ? 4 : 2;
    if (ghost) { ctx.strokeStyle = '#123f56'; ctx.setLineDash([4, 3]); }
    ctx.beginPath();
    if (unstable) { ctx.moveTo(x, y - 15); ctx.lineTo(x + 15, y + 12); ctx.lineTo(x - 15, y + 12); ctx.closePath(); }
    else ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ghost ? '#123f56' : '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(unstable ? '!' : '+', x, y + (unstable ? 3 : 0));
    const text = `${point.id} · ${point.taps} taps${unstable ? ' · unstable' : ''}${ghost ? ' · proposed' : ''}`;
    ctx.font = 'bold 12px sans-serif'; const width = ctx.measureText(text).width + 12;
    const lx = Math.max(2, Math.min(canvas.width - width - 2, x - width / 2)), ly = y > canvas.height - 43 ? y - 37 : y + 17;
    ctx.fillStyle = ghost ? '#e9f1f6' : '#fff'; ctx.fillRect(lx, ly, width, 19);
    ctx.fillStyle = '#123f56'; ctx.textAlign = 'left'; ctx.fillText(text, lx + 6, ly + 10); ctx.restore();
  };
  state.points.forEach(point => drawPoint(point));
  pending?.added.forEach(point => drawPoint(point, true));
  const cell = grid.cells[cursor];
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.strokeRect(cell.x * size + 2, cell.y * size + 2, size - 4, size - 4);
  ctx.strokeStyle = '#173e50'; ctx.lineWidth = 2; ctx.strokeRect(cell.x * size + 2, cell.y * size + 2, size - 4, size - 4);
  // 250 m scale bar, independent of responsive display size.
  ctx.fillStyle = '#fffffff0'; ctx.fillRect(12, canvas.height - 39, 148, 29); ctx.fillStyle = '#15384a'; ctx.fillRect(22, canvas.height - 20, size * 5, 3); ctx.font = '11px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('250 m', 22, canvas.height - 25);
}
export function legendHTML(layers, target) {
  let html = '';
  if (layers.heat) html += heatColors.map((color, i) => `<span class="legend-item"><i class="swatch" style="background:${color}"></i>${i === 4 ? '≥ ' : ''}${Math.round(target * i / 3)}${i < 4 ? '–' + Math.round(target * (i + 1) / 3) : ''} min</span>`).join('') + '<span class="legend-item"><i class="swatch hatch"></i>Beyond target / unreachable</span>';
  if (layers.population) html += '<span class="legend-item">■ Larger square = more people (2–34 people/cell)</span>';
  if (layers.elevation) html += '<span class="legend-item">Darker = higher · contour interval 10 m</span>';
  return html + '<span class="legend-item">○ Water point</span><span class="legend-item">△ Unstable point</span><span class="legend-item">× Closed cell</span><span class="legend-item">Dashed ○ Proposed point</span>';
}
