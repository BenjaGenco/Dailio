'use strict';
/* =========================================================================
   Dailio · gráficos (SVG hecho a mano, sin librerías)
   ========================================================================= */

/** Anillo de progreso grande (pantalla Hoy) */
function ring(ratio, size = 110, stroke = 10) {
  const r = (size - stroke) / 2 - 1, c = size / 2, C = 2 * Math.PI * r;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle class="ring-bg" cx="${c}" cy="${c}" r="${r}" fill="none" stroke-width="${stroke}"/>
    <circle class="ring-fg" cx="${c}" cy="${c}" r="${r}" fill="none" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - clamp(ratio, 0, 1))}"/>
  </svg>`;
}

/** Anillo chiquito para la tira de la semana. r = null si no había hábitos ese día. */
function miniRing(r, size = 30) {
  const st = 3.5, rad = (size - st) / 2, c = size / 2, C = 2 * Math.PI * rad;
  if (r == null) return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="var(--border)" stroke-width="1.5" stroke-dasharray="3 3"/></svg>`;
  if (r >= 1) return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${rad + st / 2}" fill="var(--accent)"/><path d="M${c - 5.5} ${c + .5} l3.6 3.6 l7 -7.4" fill="none" stroke="var(--on-accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" style="transform:rotate(-90deg)">
    <circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="var(--surface2)" stroke-width="${st}"/>
    ${r > 0 ? `<circle cx="${c}" cy="${c}" r="${rad}" fill="none" stroke="var(--accent)" stroke-width="${st}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - r)}"/>` : ''}
  </svg>`;
}

/** Calendario de los últimos meses. Cada día se puede tocar para ir a esa fecha. */
function heatmap(h, weeks = 26) {
  const t = today(), cell = 13, gap = 3, left = 24, top = 18;
  const start = addDays(weekStart(t), -(weeks - 1) * 7);
  const color = h ? h.color : state.settings.accent;
  let cells = '', months = '', lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const ws = addDays(start, w * 7);
    if (ws.getMonth() !== lastMonth) {
      lastMonth = ws.getMonth();
      if (w < weeks - 2) months += `<text class="chart-axis" x="${left + w * (cell + gap)}" y="10">${MONTHS_SHORT[lastMonth]}</text>`;
    }
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i); if (d > t) continue;
      const k = keyOf(d);
      const x = left + w * (cell + gap), y = top + i * (cell + gap);
      let level, tip;
      if (h) {
        if (k < h.createdAt) { level = -1; tip = 'Antes de crear el hábito'; }
        else if (h.freq === 'days' && !isScheduled(h, d)) { level = -1; tip = 'No le toca'; }
        else if (isOff(h, k)) { level = -2; tip = isSkipped(h, k) ? 'Saltado' : 'De vacaciones'; }
        else if (isQuit(h)) {
          level = isDone(h, k) ? 1 : 0;
          tip = isDone(h, k) ? 'Sin recaídas' : (h.type === 'count' ? `${fmtNum(getVal(h, k))} ${h.unit} (te pasaste)` : 'Recaída');
        } else {
          level = progress(h, k);
          tip = h.type === 'count' ? `${fmtNum(getVal(h, k))} ${h.unit}` : (isDone(h, k) ? 'Hecho' : 'No hecho');
        }
      } else {
        const r = dayRate(d);
        if (r == null) { const off = pauseOn(k) ? 'De vacaciones' : state.skips[k] ? 'Día libre' : ''; level = off ? -2 : -1; tip = off || 'Sin hábitos'; }
        else { level = r; tip = pct(r); }
      }
      const fill = level === -2 ? 'url(#hmSkip)' : level <= 0 ? 'var(--surface2)' : color;
      const op = level === -1 ? .45 : level <= 0 ? 1 : .2 + .8 * level;
      cells += `<rect class="hm-cell" data-action="goto-day" data-date="${k}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${fill}" fill-opacity="${op}"><title>${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}: ${esc(tip)}</title></rect>`;
    }
  }
  const labels = [[0, 'L'], [2, 'M'], [4, 'V']].map(([i, l]) => `<text class="chart-axis" x="0" y="${top + i * (cell + gap) + 10}">${l}</text>`).join('');
  const W = left + weeks * (cell + gap), H = top + 7 * (cell + gap);
  const defs = `<defs><pattern id="hmSkip" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="5" height="5" fill="var(--surface2)"/><line x1="0" y1="0" x2="0" y2="5" stroke="var(--muted)" stroke-width="2" stroke-opacity=".45"/></pattern></defs>`;
  const legend = [0, .25, .5, .75, 1].map(l => `<i style="background:${l === 0 ? 'var(--surface2)' : color};opacity:${l === 0 ? 1 : .2 + .8 * l}"></i>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="min-width:${W}px;max-width:${W * 1.4}px" role="img" aria-label="Calendario de los últimos ${weeks} semanas">${defs}${months}${labels}${cells}</svg>
    <div class="legend"><span class="muted">Tocá un día para ir a esa fecha</span><span class="grow"></span>Menos ${legend} Más <i class="skip-swatch"></i> ${state.pauses.length ? 'Saltado o vacaciones' : 'Saltado'}</div>`;
}

/** Barras de los últimos 30 días */
function barChart(h) {
  const t = today(), n = 30, W = 420, H = 160, padL = 28, padB = 20, bw = (W - padL) / n;
  const color = h ? h.color : state.settings.accent;
  const isCount = h && h.type === 'count';
  const vals = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(t, -i), k = keyOf(d);
    let v = null;
    if (!h) v = dayRate(d);
    else if (k < h.createdAt || (h.freq === 'days' && !isScheduled(h, d)) || isOff(h, k)) v = null;
    else if (isCount) v = getVal(h, k);
    else if (isQuit(h)) v = isDone(h, k) ? 1 : -1;      // -1 = recaída
    else v = isDone(h, k) ? 1 : 0;
    vals.push({ d, v, k });
  }
  const max = isCount ? Math.max(h.target, 1, ...vals.map(x => x.v || 0)) * 1.1 : 1;
  const yOf = v => (H - padB) - (v / max) * (H - padB - 8);
  let bars = '';
  vals.forEach(({ d, v, k }, i) => {
    const x = padL + i * bw + 1.5, w = bw - 3;
    let label;
    if (v == null) label = 'sin datos';
    else if (isCount) label = `${fmtNum(v)} ${h.unit}`;
    else if (h && isQuit(h)) label = v > 0 ? 'sin recaídas' : 'recaída';
    else label = h ? (v ? 'hecho' : 'no hecho') : pct(v);
    const tip = `<title>${esc(`${shortDate(d)}: ${label}`)}</title>`;
    if (v == null || v === 0) {
      bars += `<rect data-action="goto-day" data-date="${k}" x="${x}" y="${H - padB - 3}" width="${w}" height="3" rx="1.5" fill="var(--border)">${tip}</rect>`;
    } else if (v < 0) {
      bars += `<rect data-action="goto-day" data-date="${k}" x="${x}" y="${H - padB - 18}" width="${w}" height="18" rx="3" fill="var(--danger)" fill-opacity=".8">${tip}</rect>`;
    } else {
      const y = yOf(v);
      const over = isCount && isQuit(h) && v > h.target;
      const under = isCount && !isQuit(h) && v < h.target;
      bars += `<rect data-action="goto-day" data-date="${k}" x="${x}" y="${y}" width="${w}" height="${H - padB - y}" rx="3" fill="${over ? 'var(--danger)' : color}" fill-opacity="${under ? .55 : 1}">${tip}</rect>`;
    }
    if (i % 5 === 4 || i === n - 1) bars += `<text class="chart-axis" x="${x + w / 2}" y="${H - 5}" text-anchor="middle">${d.getDate()}</text>`;
  });
  const ticks = isCount
    ? [0, h.target].map(v => `<text class="chart-axis" x="${padL - 6}" y="${yOf(v) + 3}" text-anchor="end">${fmtNum(v)}</text>`).join('') +
      `<line x1="${padL}" x2="${W}" y1="${yOf(h.target)}" y2="${yOf(h.target)}" stroke="var(--muted)" stroke-dasharray="4 4" stroke-width="1"/>`
    : [0, .5, 1].map(v => `<text class="chart-axis" x="${padL - 6}" y="${yOf(v) + 3}" text-anchor="end">${v * 100}%</text>
        <line x1="${padL}" x2="${W}" y1="${yOf(v)}" y2="${yOf(v)}" stroke="var(--border)" stroke-width="1"/>`).join('');
  return `<svg class="bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Últimos 30 días">${ticks}${bars}</svg>`;
}

/** Línea de cumplimiento semanal (últimas 12 semanas) */
function trendChart(h) {
  const data = weeklyTrend(12, h);
  const W = 420, H = 160, padL = 30, padR = 8, padT = 10, padB = 22;
  const color = h ? h.color : state.settings.accent;
  const xOf = i => padL + i * (W - padL - padR) / (data.length - 1);
  const yOf = v => padT + (1 - v) * (H - padT - padB);
  const grid = [0, .5, 1].map(v => `<line x1="${padL}" x2="${W - padR}" y1="${yOf(v)}" y2="${yOf(v)}" stroke="var(--border)"/>
    <text class="chart-axis" x="${padL - 6}" y="${yOf(v) + 3}" text-anchor="end">${v * 100}%</text>`).join('');
  // tramos continuos (los null cortan la línea)
  let path = '', area = '', seg = [];
  const flush = () => {
    if (seg.length > 1) {
      path += 'M' + seg.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');
      area += `M${seg[0][0].toFixed(1)} ${yOf(0)} L` + seg.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L') + ` L${seg[seg.length - 1][0].toFixed(1)} ${yOf(0)} Z`;
    }
    seg = [];
  };
  data.forEach((p, i) => { if (p.rate == null) flush(); else seg.push([xOf(i), yOf(p.rate)]); });
  flush();
  const dots = data.map((p, i) => p.rate == null ? '' :
    `<circle cx="${xOf(i)}" cy="${yOf(p.rate)}" r="${i === data.length - 1 ? 4.5 : 3}" fill="${i === data.length - 1 ? color : 'var(--surface)'}" stroke="${color}" stroke-width="2"><title>Semana del ${shortDate(p.ws)}: ${pct(p.rate)}</title></circle>`).join('');
  const labels = data.map((p, i) => (i % 3 === 0 || i === data.length - 1)
    ? `<text class="chart-axis" x="${xOf(i)}" y="${H - 6}" text-anchor="middle">${i === data.length - 1 ? 'esta' : shortDate(p.ws)}</text>` : '').join('');
  if (!data.some(p => p.rate != null)) return '<p class="muted chart-empty">Todavía no hay datos suficientes.</p>';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumplimiento por semana">${grid}
    <path d="${area}" fill="${color}" fill-opacity=".12"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}${labels}</svg>`;
}

/** Barras horizontales por día de la semana */
function weekdayChart(h) {
  const habits = h ? [h] : activeHabits().filter(x => x.freq !== 'weekly');
  const rates = weekdayRates(habits, 84);
  const color = h ? h.color : state.settings.accent;
  const W = 420, rowH = 21, labelW = 36, valW = 44, H = rowH * 7;
  const rows = WEEK_ORDER.map((wd, i) => {
    const r = rates[wd], y = i * rowH, bw = (W - labelW - valW) * (r || 0);
    return `<text class="chart-axis" x="0" y="${y + 14}" style="font-size:11px">${DAY_ABBR[wd]}</text>
      <rect x="${labelW}" y="${y + 4}" width="${W - labelW - valW}" height="12" rx="6" fill="var(--surface2)"/>
      ${bw > 0 ? `<rect x="${labelW}" y="${y + 4}" width="${Math.max(bw, 12)}" height="12" rx="6" fill="${color}"/>` : ''}
      <text class="chart-axis" x="${W}" y="${y + 14}" text-anchor="end" style="font-size:11px">${r == null ? '—' : pct(r)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumplimiento por día de la semana">${rows}</svg>`;
}

/** Ánimo de los últimos 30 días */
function moodChart() {
  const data = moodSeries(30);
  if (!data.some(p => p.mood)) return '<p class="muted chart-empty">Todavía no registraste tu ánimo. Hacelo al final de la pantalla Hoy.</p>';
  const W = 420, H = 160, padL = 30, padR = 8, padT = 12, padB = 20;
  const xOf = i => padL + i * (W - padL - padR) / (data.length - 1);
  const yOf = v => padT + (5 - v) / 4 * (H - padT - padB);
  const grid = MOODS.map(m => `<line x1="${padL}" x2="${W - padR}" y1="${yOf(m.v)}" y2="${yOf(m.v)}" stroke="var(--border)" stroke-dasharray="${m.v === 3 ? '' : '2 4'}"/>
    <text x="${padL - 8}" y="${yOf(m.v) + 5}" text-anchor="end" font-size="13">${m.e}</text>`).join('');
  let path = '', prev = false;
  data.forEach((p, i) => {
    if (!p.mood) { prev = false; return; }
    path += `${prev ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(p.mood).toFixed(1)} `;
    prev = true;
  });
  const dots = data.map((p, i) => p.mood ? `<circle cx="${xOf(i)}" cy="${yOf(p.mood)}" r="3.5" fill="var(--accent)"><title>${shortDate(p.d)}: ${MOODS[p.mood - 1].l}</title></circle>` : '').join('');
  const labels = data.map((p, i) => (i % 5 === 4 || i === data.length - 1) ? `<text class="chart-axis" x="${xOf(i)}" y="${H - 4}" text-anchor="middle">${p.d.getDate()}</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ánimo de los últimos 30 días">${grid}<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-opacity=".6"/>${dots}${labels}</svg>`;
}

/** Barras mes a mes. data = [{ m, y, rate }]; rate undefined = un mes que todavía no llegó. El mejor mes va resaltado. */
function monthChart(data, color, { W = 420, H = 150 } = {}) {
  const padL = 30, padT = 14, padB = 20, bw = (W - padL) / data.length;
  const yOf = v => (H - padB) - v * (H - padB - padT);
  const t = today();
  const best = data.filter(p => p.rate != null).length >= 2
    ? data.reduce((b, p, i) => p.rate != null && (b < 0 || p.rate > data[b].rate) ? i : b, -1) : -1;
  const grid = [0, .5, 1].map(v => `<text class="chart-axis" x="${padL - 6}" y="${yOf(v) + 3}" text-anchor="end">${v * 100}%</text>
    <line x1="${padL}" x2="${W}" y1="${yOf(v)}" y2="${yOf(v)}" stroke="var(--border)" stroke-width="1"/>`).join('');
  let bars = '';
  data.forEach((p, i) => {
    const w = Math.min(bw - 6, 44), x = padL + i * bw + (bw - w) / 2, now = p.m === t.getMonth() && p.y === t.getFullYear();
    bars += `<text class="chart-axis" x="${x + w / 2}" y="${H - 5}" text-anchor="middle"${now ? ' font-weight="800"' : ''}>${MONTHS_SHORT[p.m]}</text>`;
    if (p.rate === undefined) return;
    const tip = `<title>${MONTHS[p.m]} ${p.y}: ${p.rate == null ? 'sin datos' : pct(p.rate)}${now ? ' (en curso)' : ''}</title>`;
    if (p.rate == null || p.rate <= 0) { bars += `<rect x="${x}" y="${H - padB - 3}" width="${w}" height="3" rx="1.5" fill="var(--border)">${tip}</rect>`; return; }
    const y = yOf(p.rate);
    bars += `<rect x="${x}" y="${y}" width="${w}" height="${H - padB - y}" rx="4" fill="${color}" fill-opacity="${i === best ? 1 : .5}">${tip}</rect>`;
    if (i === best) bars += `<text x="${x + w / 2}" y="${y - 3}" text-anchor="middle" font-size="11">🥇</text>`;
  });
  if (!data.some(p => p.rate != null)) return '<p class="muted chart-empty">Todavía no hay datos suficientes.</p>';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumplimiento mes a mes">${grid}${bars}</svg>`;
}
