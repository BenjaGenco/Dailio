'use strict';
/* =========================================================================
   Dailio · pantallas (arman el HTML de cada sección)
   ========================================================================= */

const $ = sel => document.querySelector(sel);
const ui = { view: 'hoy', date: keyOf(today()), scope: 'all', heatWeeks: 26, mini: false };

function render() {
  document.querySelectorAll('.tab').forEach(b => {
    const on = b.dataset.view === ui.view;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  const views = { hoy: renderToday, stats: renderStats, habitos: renderManage, ajustes: renderSettings };
  $('#app').innerHTML = (views[ui.view] || renderToday)();
  // Los mapas de calor anchos arrancan mostrando lo más reciente (a la derecha)
  document.querySelectorAll('.heat-scroll').forEach(el => { el.scrollLeft = el.scrollWidth; });
}

/* ---------------------------- Textos de apoyo ---------------------------- */
function freqText(h) {
  if (h.freq === 'days') return WEEK_ORDER.filter(d => h.days.includes(d)).map(d => DAY_ABBR[d]).join(' · ') || 'Sin días';
  if (h.freq === 'weekly') return `${h.times} ${h.times === 1 ? 'vez' : 'veces'} por semana`;
  return 'Todos los días';
}

function goalText(h) {
  if (isQuit(h)) return h.type === 'count' ? `Máximo ${fmtNum(h.target)} ${esc(h.unit)} por día` : 'Evitar';
  return h.type === 'count' ? `Meta: ${fmtNum(h.target)} ${esc(h.unit)}` : 'Sí / No';
}

const slotOf = h => SLOTS.find(s => s.id === h.timeOfDay) || SLOTS[3];

function greeting() {
  const hr = new Date().getHours();
  const g = hr < 6 ? 'Buenas noches' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
  return state.settings.name ? `${g}, ${esc(state.settings.name)}` : g;
}

const phraseOfDay = () => PHRASES[Math.floor(today().getTime() / 864e5) % PHRASES.length];

/** Primera vez (o sin hábitos): ideas de un toque, el nombre para el saludo y por qué tus datos están seguros. */
function emptyState() {
  const ideas = TEMPLATES.map((t, i) => [t, i]).filter(([t]) => t.goal !== 'quit').slice(0, 8)
    .concat(TEMPLATES.map((t, i) => [t, i]).filter(([t]) => t.goal === 'quit').slice(0, 2))
    .map(([t, i]) => `<button type="button" class="template-chip ${t.goal === 'quit' ? 'quit' : ''}" data-action="new-from-template" data-i="${i}">${t.emoji} ${esc(t.name)}</button>`).join('');
  return `<div class="card empty">
    <div class="big">🌱</div>
    <h2>Empecemos</h2>
    <p>Tocá una idea para crear tu primer hábito (después la podés ajustar) o inventá el tuyo.</p>
    <div class="empty-ideas">${ideas}</div>
    <div class="actions">
      <button class="btn primary" data-action="new-habit">+ Crear mi hábito</button>
      <button class="btn" data-action="load-examples">Probar con ejemplos</button>
    </div>
    ${state.settings.name ? '' : `<label class="empty-name">¿Cómo te llamás? <input class="text-input" data-input="name" maxlength="30" placeholder="Opcional, para saludarte"></label>`}
    <p class="empty-note">🔒 Todo se guarda solo ${IS_APP ? 'en esta computadora' : 'en este navegador'}: sin cuentas, sin internet, sin publicidad.</p>
  </div>`;
}

/* ---------------------------- Vista: Hoy ---------------------------- */
function renderToday() {
  if (ui.mini) return miniView();
  const all = activeHabits();
  if (!state.habits.length) return emptyState();
  if (!all.length) {
    return `<div class="card empty"><div class="big">🗂️</div><h2>Todos tus hábitos están archivados</h2>
      <p>Restauralos desde la pestaña Hábitos o creá uno nuevo.</p>
      <div class="actions"><button class="btn primary" data-action="new-habit">+ Nuevo hábito</button>
      <button class="btn" data-action="view" data-view="habitos">Ir a Hábitos</button></div></div>`;
  }

  const date = parseKey(ui.date), k = ui.date, t = today();
  const isToday = k === keyOf(t);
  const diff = daysBetween(date, t);
  const rel = isToday ? greeting() : diff === 1 ? 'Ayer' : `Hace ${diff} días`;

  const visible = all.filter(h => h.freq !== 'weekly' && isScheduled(h, date) && (!isQuit(h) || k >= h.createdAt));
  const build = visible.filter(h => !isQuit(h));
  const quit = visible.filter(isQuit);
  const weekly = all.filter(h => h.freq === 'weekly');
  const rest = all.filter(h => h.freq === 'days' && !isScheduled(h, date));

  const tracked = visible.filter(h => k >= h.createdAt && !isOff(h, k));
  const done = tracked.filter(h => isDone(h, k)).length;
  const ratio = tracked.length ? done / tracked.length : 0;

  let n = 0;
  const rows = list => `<div class="habit-list">${list.map(h => habitRow(h, k, ++n)).join('')}</div>`;
  let sections = '';
  if (!build.length && !quit.length) {
    sections += `<p class="muted day-free">${weekly.length ? 'No hay hábitos diarios para este día.' : 'No hay hábitos para este día. ¡Día libre! 🎉'}</p>`;
  }
  if (build.some(h => h.timeOfDay !== 'any')) {
    for (const s of SLOTS) {
      const list = build.filter(h => h.timeOfDay === s.id);
      if (list.length) sections += `<div class="section-title">${s.icon} ${s.label}</div>${rows(list)}`;
    }
  } else if (build.length) {
    sections += `<div class="section-title">Hábitos del día</div>${rows(build)}`;
  }
  if (quit.length) sections += `<div class="section-title">🚫 Evitando</div>${rows(quit)}`;
  if (weekly.length) sections += `<div class="section-title">🎯 Metas semanales</div>${rows(weekly)}`;
  if (rest.length) {
    sections += `<div class="section-title">Hoy no les toca</div>
      <div class="rest-list">${rest.map(h => `<span class="rest-chip">${esc(h.emoji)} ${esc(h.name)}</span>`).join('')}</div>`;
  }

  const banner = isToday ? todayBanner() : null;
  const canSkip = skippableOn(date).length > 0;
  const hasSkips = !!state.skips[k];
  // "Día libre" saltea todo lo pendiente; cuando ya no queda nada pendiente, se puede deshacer.
  const dayOff = canSkip
    ? `<button class="btn ghost small" data-action="day-off" data-on="1" title="Saltea los hábitos pendientes de este día sin cortar tus rachas (por ejemplo, si estás enfermo o de viaje)">⏭ Marcar día libre</button>`
    : hasSkips ? `<button class="btn ghost small" data-action="day-off" data-on="0" title="Vuelve a poner como pendientes los hábitos saltados de este día">↩️ Quitar el día libre</button>` : '';

  return `
  <section class="today-head">
    <div class="today-title">
      <div class="muted">${rel}</div>
      <h1>${dateLabel(date)}</h1>
      ${isToday ? `<p class="phrase">“${esc(phraseOfDay())}”</p>` : ''}
    </div>
    <div class="ring-wrap" title="Progreso del día">
      ${ring(ratio)}
      <div class="ring-text"><div><strong>${tracked.length ? Math.round(ratio * 100) + '%' : '—'}</strong><small>${done}/${tracked.length}</small></div></div>
    </div>
  </section>
  ${weekStrip(date)}
  ${banner ? `<div class="banner ${banner.tone}"><span>${banner.icon}</span><span>${banner.html}</span></div>` : ''}
  ${isToday ? reviewCard() + yearCard() : ''}
  ${state.settings.todayView === 'week' ? weekGrid(date) : `${sections}
  ${dayOff ? `<div class="day-off">${dayOff}</div>` : ''}
  ${dayCard(k)}`}`;
}

/* ---------------------------- Modo mini (programa): ventanita fija con los hábitos de hoy ---------------------------- */
function miniView() {
  const t = today(), k = keyOf(t), all = activeHabits();
  const list = all.filter(h => h.freq === 'weekly' || (isScheduled(h, t) && (!isQuit(h) || k >= h.createdAt)));
  const tracked = list.filter(h => h.freq !== 'weekly' && k >= h.createdAt && !isOff(h, k));
  const done = tracked.filter(h => isDone(h, k)).length, ratio = tracked.length ? done / tracked.length : 0;
  let n = 0;
  return `<div class="mini-head">
      <div class="grow"><b>${dateLabel(t)}</b><small>${tracked.length ? `${done} de ${tracked.length} · ${Math.round(ratio * 100)}%` : 'Sin hábitos para hoy'}</small></div>
      <button class="icon-btn" data-action="mini-exit" title="Volver a la ventana grande" aria-label="Volver a la ventana grande">⤢</button>
    </div>
    <div class="mini-progress" aria-hidden="true"><span style="width:${ratio * 100}%"></span></div>
    ${list.length ? `<div class="habit-list">${list.map(h => habitRow(h, k, ++n)).join('')}</div>`
      : `<p class="muted mini-empty">${all.length ? 'Hoy no te toca ningún hábito. ¡Día libre! 🎉' : 'Todavía no tenés hábitos. Volvé a la ventana grande para crear el primero.'}</p>`}`;
}

/* ---------------------------- Vista Semana: todos los hábitos × 7 días ---------------------------- */
function weekGrid(date) {
  const ws = weekStart(date), t = today(), tk = keyOf(t);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const all = activeHabits();
  const groups = [
    ['', all.filter(h => !isQuit(h) && h.freq !== 'weekly')],
    ['🚫 Evitando', all.filter(isQuit)],
    ['🎯 Metas semanales', all.filter(h => h.freq === 'weekly')],
  ].filter(([, list]) => list.length);
  const head = days.map(d => {
    const k = keyOf(d);
    return `<th scope="col" class="${k === tk ? 'is-today' : ''}"><button class="wg-day" data-action="open-day" data-date="${k}" ${d > t ? 'disabled' : ''} title="Ver el ${dateLabel(d)}" aria-label="${dateLabel(d)}"><span>${DAY_SHORT[d.getDay()]}</span><b>${d.getDate()}</b></button></th>`;
  }).join('');
  const rows = groups.map(([title, list]) =>
    (title ? `<tr class="wg-group"><th colspan="9" scope="rowgroup">${title}</th></tr>` : '') +
    list.map(h => {
      const p = weekProgress(h, ws);
      const full = p.due > 0 && p.done >= p.due;
      const tip = h.freq === 'weekly' ? `${p.done} de ${p.due} veces esta semana` : `${p.done} de ${p.due} ${p.due === 1 ? 'día' : 'días'} cumplidos`;
      return `<tr style="--hc:${h.color}">
        <th scope="row" class="wg-name"><button class="link" data-action="scope" data-id="${h.id}" title="Ver estadísticas de ${esc(h.name)}"><span class="wg-emoji">${esc(h.emoji) || '•'}</span><span class="wg-text">${esc(h.name)}</span></button></th>
        ${days.map(d => `<td>${weekCell(h, d, t)}</td>`).join('')}
        <td class="wg-sum ${full ? 'full' : ''}" title="${tip}">${p.due ? `${p.done}/${p.due}${full ? ' ✓' : ''}` : '—'}</td>
      </tr>`;
    }).join('')).join('');
  return `<div class="card week-grid">
    <div class="wg-scroll"><table class="wg">
      <thead><tr><th scope="col" class="wg-corner">Semana del ${shortDate(ws)}</th>${head}<th scope="col" class="wg-sum-h">Total</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="muted wg-hint">Tocá un casillero para marcarlo o desmarcarlo. Tocá un día para verlo completo (ánimo, nota y cantidades exactas).</p>
  </div>`;
}

/** Un casillero de la vista Semana */
function weekCell(h, d, t) {
  const k = keyOf(d), when = dateLabel(d);
  if (d > t) return '<span class="wg-box future" aria-hidden="true"></span>';
  if (k < h.createdAt) return `<span class="wg-box none" title="${when}: todavía no existía">·</span>`;
  if (h.freq === 'days' && !isScheduled(h, d)) return `<span class="wg-box none" title="${when}: no le toca">–</span>`;
  if (isSkipped(h, k)) return `<button class="wg-box skip" data-action="unskip" data-id="${h.id}" data-k="${k}" title="${when}: saltado · tocá para retomarlo" aria-label="${esc(h.name)}, ${when}: saltado">⏭</button>`;
  const v = getVal(h, k), ok = isDone(h, k), paused = isOff(h, k) ? 'paused' : '';
  const name = esc(h.name), unit = esc(h.unit);
  if (isQuit(h)) {
    if (h.type === 'count') {
      return `<button class="wg-box quit count ${ok ? 'clean' : 'slip'}" data-action="open-day" data-date="${k}" title="${when}: ${fmtNum(v)} ${unit} (máx. ${fmtNum(h.target)}) · tocá para editar ese día" aria-label="${name}, ${when}: ${fmtNum(v)} ${unit}">${fmtNum(v)}</button>`;
    }
    return `<button class="wg-box quit ${ok ? 'clean' : 'slip'}" data-action="toggle" data-id="${h.id}" data-k="${k}" title="${when}: ${ok ? 'sin recaídas · tocá para registrar una recaída' : 'recaída · tocá para quitarla'}" aria-label="${name}, ${when}: ${ok ? 'sin recaídas' : 'recaída'}">${ok ? '✓' : '✕'}</button>`;
  }
  if (h.type === 'count') {
    return `<button class="wg-box count ${ok ? 'on' : ''} ${paused}" style="--p:${progress(h, k) * 100}%" data-action="wk-count" data-id="${h.id}" data-k="${k}" title="${when}: ${fmtNum(v)} / ${fmtNum(h.target)} ${unit} · ${ok ? 'tocá para borrar' : 'tocá para completar'}" aria-label="${name}, ${when}: ${fmtNum(v)} de ${fmtNum(h.target)} ${unit}">${v ? fmtNum(v) : ''}</button>`;
  }
  return `<button class="wg-box ${ok ? 'on' : ''} ${paused}" data-action="toggle" data-id="${h.id}" data-k="${k}" aria-pressed="${ok}" title="${when}: ${ok ? 'hecho' : paused ? 'de vacaciones' : 'sin marcar'}" aria-label="${name}, ${when}">${ok ? '✓' : ''}</button>`;
}

/** "Tu año en Dailio": aparece en Hoy del 20 de diciembre al 15 de enero, hasta que lo cerrás. */
function yearCard(t = today()) {
  const y = reviewSeasonYear(t);
  if (y == null || (t.getMonth() === 11 && t.getDate() < 20) || (t.getMonth() === 0 && t.getDate() > 15)) return '';
  if (state.meta.lastYearReview === String(y)) return '';
  const r = yearReview(y);
  if (!r || r.done < 7) return '';
  return `<div class="card review year-card">
    <div class="card-head">
      <h3>🎆 Tu ${y} en Dailio</h3>
      <button class="icon-btn ghost" data-action="dismiss-year" data-y="${y}" title="Cerrar" aria-label="Cerrar el resumen del año">✕</button>
    </div>
    <p>Cumpliste tus hábitos <b>${fmtBig(r.done)} ${r.done === 1 ? 'vez' : 'veces'}</b>${r.perfect ? ` y tuviste <b>${r.perfect} ${r.perfect === 1 ? 'día perfecto' : 'días perfectos'}</b>` : ''}. Mirá tu resumen del año y compartilo.</p>
    <button class="btn small primary" data-action="year-review" data-y="${y}">Ver mi año 🎆</button>
  </div>`;
}

/** Contenido del resumen anual (se abre en una ventanita) */
function yearHTML(r) {
  const years = reviewYears().slice(-4);
  const nav = years.length > 1 ? `<div class="seg small" role="group" aria-label="Elegir año">${years.map(y =>
    `<button type="button" class="${y === r.year ? 'on' : ''}" data-action="year-review" data-y="${y}" aria-pressed="${y === r.year}">${y}</button>`).join('')}</div>` : '';
  const name = h => esc(h.emoji ? `${h.emoji} ${h.name}` : h.name);
  const fromJan = r.start.getMonth() === 0 && r.start.getDate() === 1;
  const range = r.partial ? `Del ${shortDate(r.start)} al ${shortDate(r.to)}` : fromJan ? 'Todo el año' : `Desde el ${shortDate(r.start)}`;
  const kpis = [
    ['✅', fmtBig(r.done), r.done === 1 ? 'vez cumpliste un hábito' : 'veces cumpliste un hábito'],
    ['📅', fmtBig(r.activeDays), r.activeDays === 1 ? 'día activo' : 'días activos'],
    ['⭐', fmtBig(r.perfect), r.perfect === 1 ? 'día perfecto' : 'días perfectos'],
    ['📈', pct(r.rate), 'de cumplimiento'],
    ['🔥', r.best ? `${r.best.n} días` : '—', r.best ? `tu mejor racha (${name(r.best.h)})` : 'tu mejor racha'],
    ['🏆', fmtBig(r.achievements), r.achievements === 1 ? 'logro nuevo' : 'logros nuevos'],
  ];
  const high = [];
  if (r.bestMonth) high.push(['🥇', `Tu mejor mes fue <b>${MONTHS[r.bestMonth.m]}</b> (${pct(r.bestMonth.rate)}).`]);
  if (r.top) high.push(['💪', `Tu hábito más constante: <b>${name(r.top.h)}</b> (${pct(r.top.rate)}).`]);
  for (const x of r.totals) high.push([esc(x.h.emoji || '📊'), `${esc(x.h.name)}: <b>${esc(x.text)}</b> en el año.`]);
  if (r.saved > 0) high.push(['💰', `Ahorraste <b>${fmtMoney(r.saved)}</b>${r.saver ? ` gracias a ${name(r.saver.h)}` : ''}.`]);
  if (r.mood) { const m = MOODS[Math.round(r.mood) - 1]; high.push([m.e, `Tu ánimo promedio fue <b>${m.l.toLowerCase()}</b> (lo anotaste ${r.moodDays} ${r.moodDays === 1 ? 'día' : 'días'}).`]); }
  if (r.notes) high.push(['📝', `Escribiste <b>${r.notes} ${r.notes === 1 ? 'nota' : 'notas'}</b> en tu diario.`]);
  return `<div class="year-review"><div class="year-head"><h2>🎆 Tu ${r.year} en Dailio</h2>${nav}</div>
    <p class="muted year-range">${range} · ${r.habits} ${r.habits === 1 ? 'hábito' : 'hábitos'}</p>
    <div class="year-kpis">${kpis.map(([i, v, l]) => `<div class="year-kpi"><span aria-hidden="true">${i}</span><b>${v}</b><small>${l}</small></div>`).join('')}</div>
    <div><h3 class="year-sub">Mes a mes</h3>${monthChart(r.months.map((rate, m) => ({ m, y: r.year, rate })), state.settings.accent, { W: 560, H: 160 })}</div>
    ${high.length ? `<ul class="year-high">${high.map(([i, txt]) => `<li><span aria-hidden="true">${i}</span><span>${txt}</span></li>`).join('')}</ul>` : ''}
    <p class="year-note">${yearMessage(r)}</p>
    <div class="actions"><button class="btn primary" data-action="share-year" data-y="${r.year}">📸 Compartir mi año</button></div></div>`;
}

function yearMessage(r) {
  const left = r.partial ? daysBetween(today(), new Date(r.year, 11, 31)) : 0;
  const base = r.rate == null ? 'Cada hábito que marcaste sumó. 🌱'
    : r.rate >= 0.8 ? 'Un año enorme: lo que hiciste ya es parte de vos. 🌟'
    : r.rate >= 0.5 ? 'Más de la mitad de las veces elegiste tus hábitos. Eso es constancia de verdad. 💪'
    : 'Cada vez que marcaste un hábito, sumaste. Lo que aprendiste te sirve para lo que viene. 🌱';
  return left > 0 && left <= 31 ? `${base} Quedan ${left} ${left === 1 ? 'día' : 'días'} del año: ¡a cerrarlo bien!` : base;
}

/** Resumen de la semana pasada: aparece en Hoy al empezar una semana nueva, hasta que lo cerrás. */
function reviewCard() {
  if (state.meta.lastWeekReview === keyOf(weekStart(today()))) return '';
  const r = weekReview();
  if (!r) return '';
  const diff = r.prev != null ? Math.round((r.rate - r.prev) * 100) : null;
  const lines = [`Cumpliste el <b>${pct(r.rate)}</b> de tus hábitos${diff != null && Math.abs(diff) >= 3 ? ` (${Math.abs(diff)} puntos ${diff > 0 ? 'más' : 'menos'} que la semana anterior)` : ''}.`];
  if (r.perfect) lines.push(`Tuviste <b>${r.perfect} ${r.perfect === 1 ? 'día perfecto' : 'días perfectos'}</b>.`);
  if (r.best && r.best.rate > 0) lines.push(`Tu hábito más constante fue <b>${esc(r.best.h.emoji ? r.best.h.emoji + ' ' + r.best.h.name : r.best.h.name)}</b> (${pct(r.best.rate)}).`);
  if (r.mood) { const m = MOODS[Math.round(r.mood) - 1]; lines.push(`Tu ánimo promedio fue ${m.e} <b>${m.l.toLowerCase()}</b>.`); }
  const body = r.rate === 0
    ? '<p>La semana pasada no marcaste ningún hábito. No pasa nada: esta semana es una nueva oportunidad. Empezá por el más fácil. 🌱</p>'
    : `<ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>`;
  return `<div class="card review">
    <div class="card-head">
      <h3>📅 Tu semana pasada <span class="muted light">· ${shortDate(r.ws)} al ${shortDate(r.we)}</span></h3>
      <button class="icon-btn ghost" data-action="dismiss-review" title="Cerrar" aria-label="Cerrar el resumen">✕</button>
    </div>
    ${body}
    <button class="btn small primary" data-action="dismiss-review">${r.rate === 0 ? '¡Arranco hoy! 🌱' : '¡Vamos por otra semana! 💪'}</button>
  </div>`;
}

function weekStrip(date) {
  const ws = weekStart(date), t = today(), tk = keyOf(t);
  let cells = '';
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), k = keyOf(d), future = d > t;
    const r = future ? null : dayRate(d);
    cells += `<button class="ws-day ${k === ui.date ? 'sel' : ''} ${k === tk ? 'is-today' : ''}" data-action="goto-day" data-date="${k}"
      ${future ? 'disabled' : ''} title="${dateLabel(d)}${r != null ? ': ' + pct(r) : ''}" aria-label="${dateLabel(d)}">
      <span class="ws-name">${DAY_SHORT[d.getDay()]}</span>${future ? '<span class="ws-ring-empty"></span>' : miniRing(r)}<span class="ws-num">${d.getDate()}</span>
    </button>`;
  }
  const atCurrentWeek = keyOf(ws) >= keyOf(weekStart(t));
  return `<div class="week-strip">
    <button class="icon-btn ghost" data-action="week-prev" title="Semana anterior" aria-label="Semana anterior">‹</button>
    <div class="ws-days">${cells}</div>
    <button class="icon-btn ghost" data-action="week-next" title="Semana siguiente" aria-label="Semana siguiente" ${atCurrentWeek ? 'disabled' : ''}>›</button>
    ${ui.date !== tk ? '<button class="btn small" data-action="day-today">Hoy</button>' : ''}
    <div class="seg small view-seg" role="group" aria-label="Ver un día o la semana entera">${[['day', 'Día'], ['week', 'Semana']].map(([v, l]) =>
      `<button type="button" class="${state.settings.todayView === v ? 'on' : ''}" data-action="today-view" data-v="${v}" aria-pressed="${state.settings.todayView === v}" title="${v === 'week' ? 'Ver todos tus hábitos de la semana en una grilla' : 'Ver los hábitos de un día'}">${l}</button>`).join('')}</div>
  </div>`;
}

function habitRow(h, k, n) {
  const v = getVal(h, k), ok = isDone(h, k), quit = isQuit(h), skipped = isSkipped(h, k), paused = !skipped && isOff(h, k);
  const date = parseKey(k), s = habitStats(h), cls = [];
  let sub;
  if (skipped) { sub = '⏭ Saltado · no corta tu racha'; cls.push('skipped'); }
  else if (paused) { sub = '🏖️ De vacaciones · no corta tu racha'; cls.push('skipped'); }
  else if (quit) {
    sub = h.type === 'count'
      ? `${fmtNum(v)} / máx. ${fmtNum(h.target)} ${esc(h.unit)}${ok ? '' : ' · te pasaste'}`
      : ok ? 'Sin recaídas' : 'Recaída registrada';
    cls.push(ok ? 'clean' : 'slipped');
    if (savedMoney(h, s) > 0) sub += ` · 💰 ${fmtMoney(savedMoney(h, s))} ahorrados`;
  } else if (h.type === 'count') sub = `${fmtNum(v)} / ${fmtNum(h.target)} ${esc(h.unit)}`;
  else sub = ok ? '¡Hecho!' : 'Pendiente';
  if (h.freq === 'weekly') {
    const wc = weekCount(h, weekStart(date));
    sub += ` · ${wc}/${h.times} esta semana${wc >= h.times ? ' ✓' : ''}`;
  }
  if (h.reminder && !skipped && !paused && !ok) sub += ` · ⏰ ${h.reminder}`;
  if (ok && !quit && !skipped) cls.push('done');

  let control;
  if (skipped) control = `<button class="btn small" data-action="unskip" data-id="${h.id}">Retomar</button>`;
  else if (h.type === 'check') {
    control = quit
      ? `<button class="check-btn quit ${ok ? 'on' : 'slip'}" data-action="toggle" data-id="${h.id}" title="${ok ? 'Registrar una recaída' : 'Quitar la recaída'}" aria-label="${ok ? 'Registrar una recaída' : 'Quitar la recaída'}">${ok ? '✓' : '✕'}</button>`
      : `<button class="check-btn ${ok ? 'on' : ''}" data-action="toggle" data-id="${h.id}" aria-pressed="${ok}" title="Marcar como hecho" aria-label="Marcar ${esc(h.name)} como hecho">✓</button>`;
  } else {
    control = `<div class="counter ${ok && !quit ? 'on' : ''} ${quit && !ok ? 'over' : ''}">
      <button class="icon-btn" data-action="dec" data-id="${h.id}" title="Restar ${fmtNum(h.step)}" aria-label="Restar" ${v <= 0 ? 'disabled' : ''}>−</button>
      <input type="number" min="0" step="any" inputmode="decimal" value="${v}" data-input="count" data-id="${h.id}" aria-label="Cantidad de ${esc(h.name)}">
      <button class="icon-btn plus" data-action="inc" data-id="${h.id}" title="Sumar ${fmtNum(h.step)}" aria-label="Sumar">+</button>
    </div>`;
  }
  const streak = s.current >= 2 ? `<span class="streak" title="Racha actual: ${s.current} ${plural(s.current, s.weekly)}">🔥 ${s.current}${s.weekly ? ' sem' : ''}</span>` : '';
  const c = s.challenge, tk = keyOf(today());
  const chal = !c ? '' : c.won === tk ? `<span class="challenge won" title="¡Completaste el reto de ${c.target} días!">🏅 ¡Reto cumplido!</span>`
    : c.won ? '' : `<span class="challenge" title="Reto: ${c.done} de ${c.target} días cumplidos">🎯 ${c.done}/${c.target}</span>`;
  return `<div class="habit ${cls.join(' ')}" data-habit-row="${n}" data-id="${h.id}" style="--hc:${h.color};--p:${skipped || paused ? 0 : progress(h, k) * 100}%">
    <div class="habit-emoji">${esc(h.emoji) || '•'}${n <= 9 ? `<span class="kbd-hint" aria-hidden="true">${n}</span>` : ''}</div>
    <div class="habit-info">
      <div class="habit-name"><button class="link" data-action="scope" data-id="${h.id}" title="Ver estadísticas de este hábito">${esc(h.name)}</button>${streak}${chal}</div>
      <div class="habit-sub">${sub}</div>
    </div>
    <div class="habit-controls">
      ${control}
      <button class="icon-btn ghost menu-btn" data-action="menu" data-id="${h.id}" title="Más opciones" aria-label="Más opciones" aria-haspopup="menu">⋯</button>
    </div>
  </div>`;
}

function dayCard(k) {
  const e = dayEntry(k);
  return `<div class="card day-card">
    <div class="card-head"><h3>¿Cómo fue tu día?</h3><span class="muted small-text">Opcional · queda solo en tu PC</span></div>
    <div class="moods" role="group" aria-label="Ánimo del día">${MOODS.map(m =>
      `<button class="mood ${e.mood === m.v ? 'on' : ''}" data-action="mood" data-v="${m.v}" title="${m.l}" aria-pressed="${e.mood === m.v}"><span>${m.e}</span><small>${m.l}</small></button>`).join('')}</div>
    <textarea data-input="note" rows="2" maxlength="2000" placeholder="Algo que quieras recordar de este día…">${esc(e.note || '')}</textarea>
  </div>`;
}

/* ---------------------------- Vista: Estadísticas ---------------------------- */
function renderStats() {
  const habits = activeHabits();
  if (!habits.length) return emptyState();
  if (ui.scope !== 'all' && !habits.some(h => h.id === ui.scope)) ui.scope = 'all';
  const h = habits.find(x => x.id === ui.scope);

  const options = `<option value="all">Todos los hábitos</option>` +
    habits.map(x => `<option value="${x.id}" ${x.id === ui.scope ? 'selected' : ''}>${esc(x.emoji)} ${esc(x.name)}</option>`).join('');

  let kpis, intro = '';
  if (h) {
    const s = habitStats(h);
    kpis = [
      ['Racha actual', `${s.current} <small>${plural(s.current, s.weekly)}</small>`],
      ['Mejor racha', `${s.best} <small>${plural(s.best, s.weekly)}</small>`],
      [h.freq === 'weekly' ? 'Cumplimiento (8 sem.)' : 'Cumplimiento (30 días)', pct(s.rate)],
      [isQuit(h) ? 'Días sin recaer' : 'Días cumplidos', s.total],
      ...(savedMoney(h, s) > 0 ? [['💰 Plata ahorrada', fmtMoney(savedMoney(h, s))]] : []),
      ...(s.challenge ? [s.challenge.won ? ['🏅 Reto cumplido', `${s.challenge.target} <small>días · ${shortDate(parseKey(s.challenge.won))}</small>`] : ['🎯 Reto', `${s.challenge.done} <small>de ${s.challenge.target} días</small>`]] : []),
      ...(h.type === 'count' && !isQuit(h) ? [['Total acumulado', esc(totalText(h)).replace(/ (.+)$/, ' <small>$1</small>')]] : []),
      ...(h.type === 'count' ? [['Promedio por día (30 d)', `${fmtNum(Math.round(s.avg30 * 10) / 10)} <small>${esc(h.unit)}</small>`]] : []),
    ];
    intro = `<div class="habit-intro" style="--hc:${h.color}">
      <div class="habit-emoji">${esc(h.emoji) || '•'}</div>
      <div class="grow">
        <div class="habit-name">${esc(h.name)}${isQuit(h) ? ' <span class="tag">Evitar</span>' : ''}</div>
        <div class="habit-sub">${goalText(h)} · ${freqText(h)} · desde el ${shortDate(parseKey(h.createdAt))}</div>
        ${h.why ? `<div class="habit-why">💭 ${esc(h.why)}</div>` : ''}
      </div>
      <button class="btn small" data-action="edit" data-id="${h.id}">✏️ Editar</button>
    </div>`;
  } else {
    const s = overallStats();
    kpis = [
      ['Hoy', pct(s.todayRate)],
      ['Días perfectos seguidos', `${s.current} <small>${plural(s.current)}</small>`],
      ['Récord de días perfectos', `${s.best} <small>${plural(s.best)}</small>`],
      ['Cumplimiento (30 días)', pct(s.rate)],
      ['Total completados', s.total],
    ];
  }

  const ins = h ? [] : insights();
  const hasMood = Object.values(state.days).some(e => e.mood);
  return `
  <div class="page-head">
    <h1>Estadísticas</h1>
    <div class="inline">
      <button class="btn small" data-action="share" title="Crear una imagen con tu progreso para mandar o guardar">📸 Compartir</button>
      <select class="select" data-input="scope" aria-label="Elegir hábito">${options}</select>
    </div>
  </div>
  ${intro}
  <div class="kpis">${kpis.map(([l, v]) => `<div class="card kpi"><div class="label">${l}</div><div class="value">${v}</div></div>`).join('')}</div>

  ${ins.length ? `<div class="card chart-card insights"><h3>💡 Lo que dicen tus datos</h3>
    <ul>${ins.map(i => `<li><span class="ins-icon">${i.icon}</span><span>${i.html}</span></li>`).join('')}</ul></div>` : ''}

  <div class="card chart-card">
    <div class="card-head"><h3>${ui.heatWeeks === 53 ? 'Último año' : 'Últimos 6 meses'}</h3>
      <div class="seg small" role="group" aria-label="Período">${[[26, '6 meses'], [53, '1 año']].map(([w, l]) => `<button type="button" class="${ui.heatWeeks === w ? 'on' : ''}" data-action="heat-range" data-w="${w}" aria-pressed="${ui.heatWeeks === w}">${l}</button>`).join('')}</div></div>
    <div class="heat-scroll">${heatmap(h, ui.heatWeeks)}</div>
  </div>

  <div class="card chart-card">
    <div class="card-head"><h3>Mes a mes <span class="muted light">(últimos 12 meses)</span></h3>
      ${h ? '' : `<button class="btn small" data-action="year-review" data-y="${reviewSeasonYear() ?? today().getFullYear()}" title="Tu resumen del año">🎆 Tu año</button>`}</div>
    ${monthChart(monthlyRates(h), h ? h.color : state.settings.accent, { W: 860, H: 170 })}
  </div>

  <div class="grid-2">
    <div class="card chart-card"><h3>Tendencia <span class="muted light">(últimas 12 semanas)</span></h3>${trendChart(h)}</div>
    <div class="card chart-card"><h3>Últimos 30 días</h3>${barChart(h)}</div>
  </div>
  <div class="grid-2">
    <div class="card chart-card"><h3>Por día de la semana <span class="muted light">(12 semanas)</span></h3>${weekdayChart(h)}</div>
    ${h ? '' : `<div class="card chart-card"><h3>Ánimo <span class="muted light">(30 días)</span></h3>${hasMood ? moodChart() : '<p class="muted chart-empty">Registrá cómo fue tu día al final de la pantalla Hoy y acá vas a ver cómo se relaciona con tus hábitos.</p>'}</div>`}
  </div>

  ${h ? '' : diaryCard() + achievementsCard() + habitTable(habits)}`;
}

function diaryCard() {
  const list = recentEntries(8);
  if (!list.length) return '';
  return `<div class="card chart-card diary">
    <h3>📝 Tu diario <span class="muted light">(últimos días con nota o ánimo)</span></h3>
    <ul>${list.map(e => `<li data-action="goto-day" data-date="${e.k}" tabindex="0" title="Ir a ese día">
      <span class="diary-mood">${e.mood ? MOODS[e.mood - 1].e : '📝'}</span>
      <div class="grow">
        <div class="diary-date">${dateLabel(parseKey(e.k))}${e.mood ? ` · <span class="muted">${MOODS[e.mood - 1].l}</span>` : ''}</div>
        ${e.note ? `<div class="diary-note">${esc(e.note.length > 240 ? e.note.slice(0, 240) + '…' : e.note)}</div>` : ''}
      </div>
    </li>`).join('')}</ul>
  </div>`;
}

function achievementsCard() {
  const c = achievementContext();
  const got = ACHIEVEMENTS.filter(a => state.achievements[a.id]).length;
  return `<div class="card chart-card">
    <div class="card-head"><h3>🏆 Logros</h3><span class="muted">${got} de ${ACHIEVEMENTS.length}</span></div>
    <div class="badges">${ACHIEVEMENTS.map(a => {
      const when = state.achievements[a.id];
      const val = Math.min(c[a.metric] || 0, a.target);
      return `<div class="badge ${when ? 'got' : ''}" title="${esc(a.desc)}">
        <div class="badge-icon">${a.icon}</div>
        <div class="badge-name">${esc(a.name)}</div>
        <div class="badge-desc">${esc(a.desc)}</div>
        ${when ? `<div class="badge-when">✓ ${shortDate(parseKey(when))}</div>`
          : `<div class="badge-bar"><span style="width:${val / a.target * 100}%"></span></div><div class="badge-when">${fmtNum(val)} / ${a.target}</div>`}
      </div>`;
    }).join('')}</div>
  </div>`;
}

function habitTable(habits) {
  return `<div class="card chart-card">
    <h3>Detalle por hábito</h3>
    <table class="table">
      <thead><tr><th>Hábito</th><th>Racha</th><th class="hide-sm">Mejor</th><th>Cumplimiento</th><th class="hide-sm">Total</th></tr></thead>
      <tbody>${habits.map(h => {
        const s = habitStats(h);
        return `<tr data-action="scope" data-id="${h.id}" title="Ver detalle" tabindex="0">
          <td>${esc(h.emoji)} ${esc(h.name)}</td>
          <td>${s.current >= 2 ? '🔥 ' : ''}${s.current} ${plural(s.current, s.weekly)}</td>
          <td class="hide-sm">${s.best} ${plural(s.best, s.weekly)}</td>
          <td><span class="bar-mini"><span style="width:${(s.rate || 0) * 100}%;background:${h.color}"></span></span>${pct(s.rate)}</td>
          <td class="hide-sm">${s.total}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  </div>`;
}

/* ---------------------------- Vista: Hábitos ---------------------------- */
function renderManage() {
  if (!state.habits.length) return emptyState();
  const act = state.habits.filter(h => !h.archived), arch = state.habits.filter(h => h.archived);
  const row = (h, i, list) => {
    const s = h.archived ? null : habitStats(h);
    const extra = [goalText(h), freqText(h)];
    if (h.timeOfDay !== 'any') extra.push(`${slotOf(h).icon} ${slotOf(h).label}`);
    if (h.reminder) extra.push(`⏰ ${h.reminder}`);
    if (s && s.challenge) extra.push(s.challenge.won ? `🏅 Reto de ${s.challenge.target} días cumplido` : `🎯 Reto: ${s.challenge.done}/${s.challenge.target} días`);
    return `<div class="manage-row ${h.archived ? 'archived' : ''}" style="--hc:${h.color}" ${h.archived ? '' : `draggable="true" data-drag-id="${h.id}"`}>
      ${h.archived ? '<span></span>' : '<span class="drag-handle" title="Arrastrá para cambiar el orden" aria-hidden="true">⠿</span>'}
      <div class="habit-emoji">${esc(h.emoji) || '•'}</div>
      <div class="habit-info">
        <div class="habit-name">${esc(h.name)}${isQuit(h) ? ' <span class="tag">Evitar</span>' : ''}</div>
        <div class="habit-sub">${extra.join(' · ')}</div>
        ${s ? `<div class="habit-mini">${s.current ? `🔥 Racha de ${s.current} ${plural(s.current, s.weekly)}` : 'Sin racha activa'} · ${pct(s.rate)} en ${s.weekly ? '8 semanas' : '30 días'}</div>` : ''}
      </div>
      <div class="row-actions">
        ${h.archived ? '' : `<button class="icon-btn" data-action="up" data-id="${h.id}" title="Subir" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon-btn" data-action="down" data-id="${h.id}" title="Bajar" aria-label="Bajar" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>`}
        <button class="btn small" data-action="edit" data-id="${h.id}">Editar</button>
        <button class="btn small" data-action="archive" data-id="${h.id}">${h.archived ? 'Restaurar' : 'Archivar'}</button>
        <button class="btn small danger" data-action="delete" data-id="${h.id}">Eliminar</button>
      </div>
    </div>`;
  };
  return `
  <div class="page-head">
    <h1>Mis hábitos</h1>
    <button class="btn primary" data-action="new-habit">+ Nuevo hábito</button>
  </div>
  <div class="section-title">Activos (${act.length}) ${act.length > 1 ? '<span class="muted light">· arrastrá para ordenar</span>' : ''}</div>
  ${act.length ? act.map(row).join('') : '<p class="muted">No hay hábitos activos.</p>'}
  ${arch.length ? `<div class="section-title">Archivados (${arch.length})</div>
    <p class="muted small-text">No aparecen en el día ni en las estadísticas, pero se guarda su historial.</p>
    ${arch.map(row).join('')}` : ''}`;
}

/* ---------------------------- Vista: Ajustes ---------------------------- */
function pausesList() {
  const tk = keyOf(today());
  return upcomingPauses().map(p => {
    const from = shortDate(parseKey(p.from)), to = shortDate(parseKey(p.to)), active = p.from <= tk;
    return `<div class="setting-row pause-row">
      <div><div class="setting-label">🏖️ ${active ? `De vacaciones hasta el ${to}` : `Del ${from} al ${to}`}</div>
        <div class="setting-desc">${active ? `Empezó el ${from}.` : `Faltan ${daysBetween(today(), parseKey(p.from))} ${plural(daysBetween(today(), parseKey(p.from)))}.`}</div></div>
      <button class="btn small ghost" data-action="pause-end" data-from="${p.from}">${active ? 'Terminar' : 'Quitar'}</button>
    </div>`;
  }).join('');
}

function switchRow(key, label, desc, { disabled = false } = {}) {
  return `<div class="setting-row ${disabled ? 'disabled' : ''}">
    <div><div class="setting-label">${label}</div>${desc ? `<div class="setting-desc">${desc}</div>` : ''}</div>
    <label class="switch"><input type="checkbox" data-setting="${key}" ${state.settings[key] ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span></span></label>
  </div>`;
}

/** Ajustes → Programa: la versión instalada y el botón para buscar (o instalar) una nueva. */
function updateRow() {
  const u = runtime.update || {}, m = u.manifest;
  const desc = u.state === 'checking' ? 'Buscando una versión nueva…'
    : u.state === 'installing' ? 'Actualizando…'
    : u.state === 'available' && m ? `🆕 Ya salió la <b>${esc(m.version)}</b>. Actualizar tarda unos segundos y tus datos no se tocan.`
    : u.state === 'none' ? '✅ Tenés la última versión.'
    : u.state === 'error' ? 'No se pudo revisar si hay una versión nueva (¿sin internet?).'
    : 'Las versiones nuevas se bajan de GitHub y tus datos no se tocan.';
  const busy = u.state === 'checking' || u.state === 'installing';
  return `<div class="setting-row">
    <div><div class="setting-label">Versión ${esc(APP_VERSION)}</div><div class="setting-desc">${desc}</div></div>
    ${u.state === 'available' && m
      ? `<button class="btn small primary" data-action="update-open">⬇️ Actualizar a la ${esc(m.version)}</button>`
      : `<button class="btn small" data-action="update-check" ${busy ? 'disabled' : ''}>Buscar ahora</button>`}
  </div>`;
}

function renderSettings() {
  const s = state.settings;
  const modes = [['light', '☀️ Claro'], ['dark', '🌙 Oscuro'], ['system', '💻 Sistema']];
  const zooms = [[0.9, 'Chico'], [1, 'Normal'], [1.15, 'Grande']];
  const mode = document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light';
  const themeCards = Object.entries(THEMES).map(([id, th]) => {
    const p = th[mode];
    return `<button class="theme-card ${s.theme === id ? 'active' : ''}" data-action="theme" data-id="${id}" aria-pressed="${s.theme === id}">
      <div class="theme-preview" style="background:${p.bg};border:1px solid ${p.border}">
        <i style="background:${p.surface};width:80%"></i><i style="background:${s.accent};width:45%"></i><i style="background:${p.surface2};width:65%"></i>
      </div>
      <strong>${th.name}</strong>
    </button>`;
  }).join('');
  const isPreset = COLORS.includes(s.accent);

  let notifState = '';
  if (!IS_APP) {
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    notifState = perm === 'granted' ? '<span class="pill ok">Permitidas en este navegador</span>'
      : perm === 'denied' ? '<span class="pill">Bloqueadas por el navegador</span>'
      : perm === 'unsupported' ? '<span class="pill">Este navegador no las soporta</span>'
      : '<button class="btn small" data-action="notif-permission">Permitir notificaciones</button>';
  }

  const backups = runtime.backups.length
    ? `<ul class="backup-list">${runtime.backups.map(b => `<li><span>${dateLabel(parseKey(b.date))}</span>
        <button class="btn small" data-action="restore" data-name="${esc(b.name)}">Restaurar</button></li>`).join('')}</ul>`
    : '<p class="muted small-text">Todavía no hay copias. Se crea una por día al abrir Dailio.</p>';

  return `
  <div class="page-head"><h1>Ajustes</h1></div>

  <div class="section-title">Vos</div>
  <div class="card settings-block">
    <label class="setting-row">
      <div><div class="setting-label">Tu nombre</div><div class="setting-desc">Para saludarte en la pantalla Hoy. Es opcional.</div></div>
      <input class="text-input" data-input="name" value="${esc(s.name)}" maxlength="30" placeholder="Tu nombre">
    </label>
  </div>

  <div class="section-title">Apariencia</div>
  <div class="card settings-block">
    <h3>Modo</h3>
    <p class="muted">"Sistema" sigue la configuración de Windows.</p>
    <div class="segmented">${modes.map(([v, l]) =>
      `<label><input type="radio" name="mode" value="${v}" data-input="mode" ${s.mode === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
  </div>
  <div class="card settings-block">
    <h3>Tema</h3>
    <p class="muted">Cambia los colores de fondo y de las tarjetas.</p>
    <div class="theme-grid">${themeCards}</div>
  </div>
  <div class="card settings-block">
    <h3>Color de acento</h3>
    <p class="muted">Se usa en botones, el anillo de progreso y los gráficos generales.</p>
    <div class="swatches">
      ${COLORS.map(c => `<button class="swatch ${s.accent === c ? 'active' : ''}" style="background:${c}" data-action="accent" data-id="${c}" title="${c}" aria-label="Color ${c}"></button>`).join('')}
      <label class="custom-color ${isPreset ? '' : 'active'}">Personalizado <input type="color" value="${s.accent}" data-input="accent"></label>
    </div>
  </div>
  <div class="card settings-block">
    <div class="setting-row">
      <div><div class="setting-label">Tamaño del texto</div></div>
      <div class="segmented">${zooms.map(([v, l]) =>
        `<label><input type="radio" name="zoom" value="${v}" data-input="zoom" ${s.zoom === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    </div>
    ${switchRow('celebrations', 'Celebraciones', 'Papelitos de colores cuando completás el día o desbloqueás un logro.')}
    ${switchRow('sounds', 'Sonidos', 'Un “ding” suave al completar un hábito y una melodía corta cuando completás el día.')}
  </div>

  <div class="section-title">Recordatorios</div>
  <div class="card settings-block">
    ${switchRow('notifications', 'Notificaciones', IS_APP
      ? 'Avisos de Windows a la hora de cada recordatorio. Funcionan mientras Dailio esté abierto o en la bandeja.'
      : 'Avisos del navegador. Solo funcionan con esta pestaña abierta.')}
    ${notifState ? `<div class="setting-row"><div class="setting-desc">Estado:</div>${notifState}</div>` : ''}
    <div class="setting-row">
      <div><div class="setting-label">Resumen del día</div><div class="setting-desc">A esta hora te avisa cuántos hábitos te faltan (si te falta alguno).</div></div>
      <div class="inline">
        <input type="time" class="text-input time" data-input="summaryTime" value="${s.summaryTime}">
        ${s.summaryTime ? '<button class="btn small ghost" data-action="clear-summary">Quitar</button>' : ''}
      </div>
    </div>
    <p class="muted small-text">Cada hábito puede tener su propio recordatorio: editalo y elegí la hora.</p>
    <button class="btn small" data-action="test-notif">🔔 Probar una notificación</button>
  </div>

  <div class="section-title">Vacaciones</div>
  <div class="card settings-block">
    <p class="muted small-text">¿Te vas de viaje o necesitás un descanso? Pausá tus hábitos unos días: no cortan tus rachas y no te llegan avisos. Si igual hacés alguno, suma.</p>
    ${pausesList()}
    <div class="pause-form">
      <label>Desde <input type="date" class="text-input time" id="pauseFrom" value="${keyOf(today())}" min="${keyOf(addDays(today(), -365))}" max="${keyOf(addDays(today(), 365))}"></label>
      <label>Hasta <input type="date" class="text-input time" id="pauseTo" value="${keyOf(addDays(today(), 6))}" min="${keyOf(addDays(today(), -365))}" max="${keyOf(addDays(today(), 545))}"></label>
      <button class="btn small primary" data-action="pause-add">🏖️ Pausar</button>
    </div>
  </div>

  ${IS_APP ? `<div class="section-title">Programa</div>
  <div class="card settings-block">
    ${switchRow('closeToTray', 'Seguir en segundo plano al cerrar', 'Al cerrar la ventana, Dailio queda en la bandeja del sistema (junto al reloj) para poder avisarte. Tocando su ícono podés marcar los hábitos de hoy o salir del todo.')}
    ${switchRow('autostart', 'Iniciar con Windows', 'Dailio arranca solo y minimizado al prender la computadora.' + (s.closeToTray ? '' : ' Primero activá la opción de arriba.'), { disabled: !s.closeToTray })}
    ${switchRow('checkUpdates', 'Avisarme de versiones nuevas', 'Al abrir Dailio con internet, se fija si hay una versión nueva y te pregunta si querés actualizar. Solo le consulta a GitHub el número de versión: no se envía ningún dato tuyo.')}
    ${updateRow()}
  </div>` : ''}

  <div class="section-title">Tus datos</div>
  <div class="card settings-block">
    <h3>Copia de seguridad</h3>
    <p class="muted">${IS_APP
      ? `Tus datos se guardan en un archivo de esta computadora:<br><code>${esc(runtime.dataFile.replace(/\//g, '\\'))}</code><br>Para pasarlos a la versión del navegador (o a otra PC), usá Exportar acá e Importar allá.`
      : 'Estás usando la versión del navegador: los datos se guardan en este navegador. Si borrás los datos del navegador se pierden, así que exportá una copia cada tanto. Para pasarlos al programa, usá Exportar acá e Importar allá.'}</p>
    <div class="data-actions">
      <button class="btn" data-action="export">⬇️ Exportar copia</button>
      <button class="btn" data-action="import">⬆️ Importar copia</button>
      <button class="btn" data-action="export-csv">📊 Exportar a Excel</button>
      ${IS_APP ? '<button class="btn" data-action="open-folder">📂 Abrir carpeta de datos</button>' : ''}
    </div>
  </div>
  <div class="card settings-block">
    <h3>Copias automáticas</h3>
    <p class="muted">Dailio guarda solo una copia por día (las últimas ${IS_APP ? 14 : 7}). Si algo sale mal, podés volver a cómo estaban tus datos ese día.</p>
    ${backups}
    ${IS_APP ? `<div class="setting-row folder-row">
      <div>
        <div class="setting-label">Copia extra en otra carpeta</div>
        <div class="setting-desc">${s.backupFolder
          ? `Cada día y al cerrar se guarda una copia en:<br><code>${esc(s.backupFolder.replace(/\//g, '\\'))}</code>`
          : 'Elegí una carpeta de OneDrive o Google Drive y tus copias quedan también en la nube. Si se rompe la PC, no perdés nada.'}</div>
      </div>
      <div class="inline">
        ${s.backupFolder ? '<button class="btn small ghost" data-action="backup-folder-clear">Quitar</button>' : ''}
        <button class="btn small" data-action="backup-folder">${s.backupFolder ? 'Cambiar' : '📁 Elegir carpeta'}</button>
      </div>
    </div>` : ''}
  </div>
  <div class="card settings-block danger-zone">
    <div class="setting-row">
      <div><div class="setting-label">Borrar todo</div><div class="setting-desc">Elimina todos los hábitos y su historial.</div></div>
      <button class="btn danger" data-action="reset">Borrar todo</button>
    </div>
  </div>

  <div class="section-title">Más</div>
  <div class="card settings-block">
    <div class="data-actions">
      <button class="btn" data-action="help">⌨️ Atajos de teclado</button>
      <button class="btn" data-action="news">✨ Novedades</button>
    </div>
    <p class="muted small-text about">Dailio ${APP_VERSION}${IS_APP ? ` · motor Neutralino ${esc(window.NL_VERSION || '')}` : ' · versión navegador'}${runtime.profile ? ` · perfil de prueba "${esc(runtime.profile)}"` : ''}</p>
  </div>`;
}

/* ---------------------------- Diálogos de información ---------------------------- */
function helpHTML() {
  const keys = [
    ['1 … 9', 'Marcar (o sumar) el hábito de esa posición en Hoy'],
    ['← →', 'Día anterior / siguiente (en la vista Semana, semana anterior / siguiente)'],
    ['S', 'En Hoy: ver un día o la semana entera'],
    ['H', 'Ir a Hoy'], ['E', 'Ir a Estadísticas'], ['G', 'Ir a Hábitos (gestionar)'], ['A', 'Ir a Ajustes'],
    ['N', 'Nuevo hábito'], ['?', 'Ver esta ayuda'], ['Esc', 'Cerrar menús y ventanas'],
    ...(IS_APP ? [['M', 'Modo mini: una ventanita fija arriba de todo (y M otra vez para volver)']] : []),
  ];
  return `<h2>⌨️ Atajos de teclado</h2>
    <table class="table keys"><tbody>${keys.map(([k, d]) => `<tr><td><kbd>${k}</kbd></td><td>${d}</td></tr>`).join('')}</tbody></table>`;
}

function newsHTML() {
  const items = [
    ['🗓️', 'Tu semana y tus rachas', 'Arriba de Hoy ves el progreso de cada día de la semana (tocá uno para ir a esa fecha) y cada hábito muestra su racha 🔥.'],
    ['📋', 'Vista Semana', 'En Hoy tocá «Semana» (o la tecla S): ves todos tus hábitos de la semana en una grilla y completás días atrasados de un toque.'],
    ['🌅', 'Momentos del día', 'Ordená tus hábitos en Mañana, Tarde y Noche.'],
    ['🚫', 'Hábitos para dejar', 'Registrá lo que querés evitar (fumar, el celular antes de dormir, más de 2 cafés), mirá tus días sin recaer y cuánta plata vas ahorrando.'],
    ['⏭', 'Días libres', '¿Enfermo o con un día complicado? Saltá un hábito o el día entero sin cortar tus rachas.'],
    ['🏖️', 'Vacaciones', 'Pausá tus hábitos varios días seguidos (por ejemplo, de viaje): no cortan tus rachas ni te llegan avisos. Está en Ajustes.'],
    ['😊', 'Ánimo y diario', 'Anotá cómo fue tu día. Dailio te muestra qué hábitos te hacen sentir mejor, y tus notas quedan en Estadísticas.'],
    ['📅', 'Resumen semanal', 'Cada lunes, un repaso de tu semana anterior.'],
    ['⏱', 'Temporizador', 'Para hábitos en minutos, como leer o meditar: lo arrancás desde el menú ⋯ y suma solo.'],
    ['💡', 'Ideas automáticas', 'Estadísticas te cuenta tu mejor día de la semana, tus récords y en qué vas mejorando.'],
    ...(IS_APP ? [['🔄', 'Se actualiza solo', 'Cuando hay una versión nueva, Dailio te avisa al abrirlo y se actualiza de un toque. Tus datos no se tocan.']] : []),
    ...(IS_APP ? [['📌', 'Modo mini', 'Tocá 📌 arriba a la derecha (o la tecla M): Dailio se vuelve una ventanita que queda arriba de todo, con los hábitos de hoy para marcarlos al toque. ⤢ vuelve a la ventana grande.']] : []),
    ['🎯', 'Retos', 'Al crear o editar un hábito, elegí un reto de 7, 21, 30, 66 o 100 días. Ves tu avance (🎯 12/30) y Dailio lo festeja cuando lo completás.'],
    ['🎆', 'Tu año en Dailio', 'En diciembre y enero, un resumen de tu año: veces cumplidas, días perfectos, tu mejor mes y más, para mirar y compartir. También desde Estadísticas → Mes a mes.'],
    ['📸', 'Compartí tu progreso', 'En Estadísticas, el botón Compartir arma una imagen con tus números para mandar por WhatsApp o subir a Instagram.'],
    ['🏆', 'Logros y rachas', '17 logros para desbloquear y un festejo cada vez que llegás a 7, 30 o 100 días seguidos.'],
    ['⏰', 'Recordatorios', 'Cada hábito puede avisarte a una hora, y hay un resumen diario.'],
    ['🖥️', 'Mejor programa', 'Puede quedar junto al reloj (y marcás hábitos desde ahí), iniciar con Windows y guardar copias automáticas, también en OneDrive.'],
    ['✨', 'Y más', 'Sonidos suaves al cumplir, vista de todo el año, ideas rápidas para crear hábitos, exportar a Excel, atajos de teclado, deshacer y 2 temas nuevos.'],
  ];
  return `<h2>✨ Novedades de Dailio ${APP_VERSION}</h2>
    <ul class="news">${items.map(([i, t, d]) => `<li><span class="news-icon">${i}</span><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ul>`;
}
