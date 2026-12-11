'use strict';
/* =========================================================================
   Dailio · Imagen para compartir tu progreso.
   Se dibuja con <canvas> (sin internet ni archivos externos) en formato
   1080 × 1350, que se ve bien en WhatsApp e Instagram.
   ========================================================================= */

const SHARE_W = 1080, SHARE_H = 1350;
const SHARE_FONT = '"Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const SHARE_INK = '#1c1c22', SHARE_MUTED = '#6b6b78';

/** Datos de la imagen: el resumen general, o el de un hábito si se pasa uno. */
function shareData(h = null) {
  const t = today(), start = addDays(weekStart(t), -77);   // 12 semanas, de lunes a domingo
  const cells = [];
  for (let i = 0; i < 84; i++) {
    const d = addDays(start, i), k = keyOf(d);
    let v = null;
    if (d > t) v = undefined;                                // día que todavía no llegó
    else if (!h) v = dayRate(d);
    else if (k >= h.createdAt && (h.freq !== 'days' || isScheduled(h, d)) && !isOff(h, k)) v = isQuit(h) ? (isDone(h, k) ? 1 : 0) : progress(h, k);
    cells.push(v);
  }
  const when = `${t.getDate()} de ${MONTHS[t.getMonth()]} de ${t.getFullYear()}`;
  if (h) {
    const s = habitStats(h);
    const details = [
      isQuit(h) ? (h.type === 'count' ? `Máximo ${fmtNum(h.target)} ${h.unit} por día` : 'Hábito para dejar') : (h.type === 'count' ? `Meta: ${fmtNum(h.target)} ${h.unit}` : 'Hábito diario de sí o no'),
      h.freq === 'weekly' ? `${h.times} ${h.times === 1 ? 'vez' : 'veces'} por semana` : h.freq === 'days' ? WEEK_ORDER.filter(d => h.days.includes(d)).map(d => DAY_ABBR[d]).join(' · ') : 'Todos los días',
      `Desde el ${shortDate(parseKey(h.createdAt))}`,
      ...(isQuit(h) && h.saving > 0 ? [`Ahorro: ${fmtMoney(h.saving)} por día`] : []),
      ...(s.challenge ? [s.challenge.won ? `🏅 Reto de ${s.challenge.target} días cumplido` : `🎯 Reto: ${s.challenge.done} de ${s.challenge.target} días`] : []),
    ];
    return {
      when, color: h.color, cells,
      title: `${h.emoji ? h.emoji + ' ' : ''}${h.name}`,
      subtitle: state.settings.name ? `El hábito de ${state.settings.name}` : 'Mi hábito',
      rate: s.rate, rateLabel: h.freq === 'weekly' ? 'en 8 semanas' : 'en 30 días',
      kpis: [
        ['🔥', `${s.current} ${plural(s.current, s.weekly)}`, 'Racha actual'],
        ['🏆', `${s.best} ${plural(s.best, s.weekly)}`, 'Mejor racha'],
        savedMoney(h, s) > 0 ? ['💰', fmtMoney(savedMoney(h, s)), 'Plata ahorrada']
          : h.type === 'count' && !isQuit(h) ? ['📊', totalText(h), 'En total']
          : ['✅', fmtNum(s.total), isQuit(h) ? 'Días sin recaer' : 'Veces cumplido'],
      ],
      side: { title: 'Detalles', lines: details, why: h.why || '' },
    };
  }
  const s = overallStats(), habits = activeHabits();
  const all = habits.map(x => ({ x, s: habitStats(x) }));
  const bestEver = Math.max(0, ...all.filter(o => !o.s.weekly).map(o => o.s.best));
  const streaks = all.filter(o => o.s.current > 0)
    .sort((a, b) => b.s.current - a.s.current).slice(0, 4)
    .map(({ x, s: hs }) => ({ label: `${x.emoji ? x.emoji + ' ' : ''}${x.name}`, value: `${hs.current} ${hs.weekly ? 'sem' : plural(hs.current)}`, color: x.color }));
  return {
    when, color: state.settings.accent, cells,
    title: state.settings.name ? `El progreso de ${state.settings.name}` : 'Mi progreso',
    subtitle: `${habits.length} ${habits.length === 1 ? 'hábito' : 'hábitos'} · desde el ${shortDate(earliestStart())}`,
    rate: s.rate, rateLabel: 'en 30 días',
    kpis: [
      ['⭐', fmtNum(s.perfect), s.perfect === 1 ? 'Día perfecto' : 'Días perfectos'],
      ['🏆', `${bestEver} ${plural(bestEver)}`, 'Mejor racha'],
      ['✅', fmtNum(s.total), 'Hábitos cumplidos'],
    ],
    side: { title: 'Rachas activas', streaks },
  };
}


/** Datos de la imagen del resumen anual ("Tu año en Dailio") */
function yearShareData(r) {
  const t = today(), name = state.settings.name;
  const lines = [];
  if (r.bestMonth) lines.push(`Mejor mes: ${MONTHS[r.bestMonth.m]} (${pct(r.bestMonth.rate)})`);
  if (r.top) lines.push(`Más constante: ${r.top.h.emoji ? r.top.h.emoji + ' ' : ''}${r.top.h.name}`);
  for (const x of r.totals.slice(0, 2)) lines.push(`${x.h.name}: ${x.text}`);
  if (r.saved > 0) lines.push(`Ahorro: ${fmtMoney(r.saved)}`);
  if (r.perfect) lines.push(`${fmtBig(r.activeDays)} días activos`);
  return {
    when: `${t.getDate()} de ${MONTHS[t.getMonth()]} de ${t.getFullYear()}`,
    color: state.settings.accent,
    title: name ? `El ${r.year} de ${name}` : `Mi ${r.year} en Dailio`,
    subtitle: `${fmtBig(r.done)} ${r.done === 1 ? 'vez cumplí' : 'veces cumplí'} un hábito · ${r.habits} ${r.habits === 1 ? 'hábito' : 'hábitos'}`,
    rate: r.rate, rateLabel: r.partial ? 'en lo que va del año' : `en ${r.year}`,
    kpis: [
      ['⭐', fmtBig(r.perfect), r.perfect === 1 ? 'Día perfecto' : 'Días perfectos'],
      ['🔥', r.best ? `${r.best.n} días` : '—', 'Mejor racha'],
      ['🏆', fmtBig(r.achievements), r.achievements === 1 ? 'Logro nuevo' : 'Logros nuevos'],
    ],
    months: r.months, gridTitle: 'Mes a mes',
    side: { title: 'Lo mejor del año', lines: lines.slice(0, 5) },
  };
}
/** Mezcla dos colores (t = 0 → a, t = 1 → b) */
function mixHex(a, b, t) {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

function shapeRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Recorta el texto con "…" para que entre en el ancho dado */
function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  const chars = [...text];
  while (chars.length && ctx.measureText(chars.join('') + '…').width > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Parte un texto en renglones que entren en el ancho dado (como mucho maxLines) */
function wrapText(ctx, text, max, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean), lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width <= max) { line = test; continue; }
    if (line) lines.push(line);
    line = w;
    if (lines.length === maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) lines[maxLines - 1] = fitText(ctx, lines[maxLines - 1] + ' …', max);
  return lines;
}

function drawShareImage(data) {
  const c = document.createElement('canvas');
  c.width = SHARE_W; c.height = SHARE_H;
  const ctx = c.getContext('2d');
  const color = /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : '#7c5cff';
  const font = (w, px) => `${w} ${px}px ${SHARE_FONT}`;
  const text = (s, x, y, { f = font(400, 28), fill = SHARE_INK, align = 'left', base = 'middle' } = {}) => {
    ctx.font = f; ctx.fillStyle = fill; ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
  };

  // Fondo con el color del hábito (o el de acento) y unos círculos suaves
  const g = ctx.createLinearGradient(0, 0, SHARE_W, SHARE_H);
  g.addColorStop(0, mixHex(color, '#ffffff', 0.12));
  g.addColorStop(1, mixHex(color, '#000000', 0.38));
  ctx.fillStyle = g; ctx.fillRect(0, 0, SHARE_W, SHARE_H);
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  for (const [x, y, r] of [[980, 120, 220], [90, 1250, 260], [1040, 980, 120]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

  // Tarjeta blanca
  const X = 60, Y = 60, W = 960, H = 1230, L = X + 64, R = X + W - 64, IW = R - L;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.22)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 16;
  shapeRound(ctx, X, Y, W, H, 48); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();

  // Encabezado: logo y fecha
  shapeRound(ctx, L, 112, 60, 60, 16); ctx.fillStyle = color; ctx.fill();
  text('✓', L + 30, 143, { f: font(800, 38), fill: luminance(color) > 0.45 ? '#111111' : '#ffffff', align: 'center' });
  text('Dailio', L + 78, 143, { f: font(700, 38) });
  text(data.when, R, 143, { f: font(400, 26), fill: SHARE_MUTED, align: 'right' });

  // Título
  ctx.font = font(750, 58);
  text(fitText(ctx, data.title, IW), SHARE_W / 2, 262, { f: font(750, 58), align: 'center' });
  ctx.font = font(400, 28);
  text(fitText(ctx, data.subtitle, IW), SHARE_W / 2, 318, { f: font(400, 28), fill: SHARE_MUTED, align: 'center' });

  // Anillo con el porcentaje
  const cx = SHARE_W / 2, cy = 520, r = 132;
  ctx.lineWidth = 30; ctx.lineCap = 'round';
  ctx.strokeStyle = '#ececf2'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  if (data.rate > 0) {
    ctx.strokeStyle = color; ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, data.rate)); ctx.stroke();
  }
  text(data.rate == null ? '—' : pct(data.rate), cx, cy - 10, { f: font(800, 80), align: 'center' });
  text(data.rateLabel, cx, cy + 50, { f: font(500, 26), fill: SHARE_MUTED, align: 'center' });

  // Tres números
  const kw = (IW - 40) / 3;
  data.kpis.forEach(([icon, value, label], i) => {
    const x = L + i * (kw + 20), y = 718;
    shapeRound(ctx, x, y, kw, 150, 26); ctx.fillStyle = '#f4f4f8'; ctx.fill();
    text(icon, x + kw / 2, y + 38, { f: font(400, 32), align: 'center' });
    ctx.font = font(750, 40);
    text(fitText(ctx, value, kw - 24), x + kw / 2, y + 86, { f: font(750, 40), align: 'center' });
    ctx.font = font(500, 21);
    text(fitText(ctx, label, kw - 24), x + kw / 2, y + 124, { f: font(500, 21), fill: SHARE_MUTED, align: 'center' });
  });

  // Últimas 12 semanas (cuadritos como en Estadísticas) o, en el resumen anual, barras mes a mes
  const top = 912, cell = 30, gap = 7;
  text(data.gridTitle || 'Últimas 12 semanas', L, top, { f: font(700, 24) });
  if (data.months) {
    const base = top + 32 + 7 * (cell + gap) - gap - 30, maxH = base - (top + 44);
    data.months.forEach((v, i) => {
      const x = L + i * (cell + gap);
      text(MONTHS_SHORT[i][0].toUpperCase(), x + cell / 2, base + 20, { f: font(600, 20), fill: SHARE_MUTED, align: 'center' });
      if (v === undefined) return;                           // mes que todavía no llegó
      const hh = v == null || v <= 0 ? 6 : Math.max(10, maxH * Math.min(1, v));
      shapeRound(ctx, x, base - hh, cell, hh, Math.min(7, hh / 2));
      ctx.fillStyle = v == null || v <= 0 ? '#e6e6ee' : mixHex('#ffffff', color, 0.3 + 0.7 * Math.min(1, v));
      ctx.fill();
    });
  } else {
    data.cells.forEach((v, i) => {
      if (v === undefined) return;
      const col = Math.floor(i / 7), row = i % 7;
      const x = L + col * (cell + gap), y = top + 32 + row * (cell + gap);
      shapeRound(ctx, x, y, cell, cell, 7);
      ctx.fillStyle = v == null ? '#f6f6f9' : v <= 0 ? '#e6e6ee' : mixHex('#ffffff', color, 0.3 + 0.7 * Math.min(1, v));
      ctx.fill();
    });
  }

  // Columna derecha: rachas activas (general) o detalles (de un hábito)
  const sx = L + 12 * (cell + gap) + 36, sw = R - sx;
  text(data.side.title, sx, top, { f: font(700, 24) });
  if (data.side.streaks) {
    if (!data.side.streaks.length) {
      ctx.font = font(400, 24);
      wrapText(ctx, 'Todavía no hay rachas activas. ¡Hoy es un buen día para empezar una!', sw, 4)
        .forEach((ln, i) => text(ln, sx, top + 52 + i * 34, { f: font(400, 24), fill: SHARE_MUTED }));
    }
    data.side.streaks.forEach((o, i) => {
      const y = top + 56 + i * 62;
      ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(sx + 7, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.font = font(700, 25);
      const vw = ctx.measureText('🔥 ' + o.value).width;
      text('🔥 ' + o.value, R, y, { f: font(700, 25), align: 'right' });
      ctx.font = font(400, 25);
      text(fitText(ctx, o.label, sw - vw - 40), sx + 24, y, { f: font(400, 25) });
    });
  } else {
    let y = top + 52;
    for (const ln of data.side.lines) { ctx.font = font(400, 24); text(fitText(ctx, ln, sw), sx, y, { f: font(400, 24), fill: SHARE_MUTED }); y += 36; }
    if (data.side.why) {
      y += 10;
      ctx.font = font(500, 24);
      wrapText(ctx, `💭 “${data.side.why}”`, sw, 4).forEach(ln => { text(ln, sx, y, { f: font(500, 24) }); y += 34; });
    }
  }

  // Pie
  text('Hecho con Dailio · tu tracker de hábitos', SHARE_W / 2, 1248, { f: font(500, 22), fill: SHARE_MUTED, align: 'center' });
  return c;
}
