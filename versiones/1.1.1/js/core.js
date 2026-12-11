'use strict';
/* =========================================================================
   Dailio · núcleo
   Constantes, fechas, estado y toda la lógica de hábitos, estadísticas,
   ideas, logros y recordatorios. No toca la pantalla ni el disco, así se
   puede probar solo (ver pruebas/tests.html).
   ========================================================================= */

const APP_VERSION = '1.1.1';
const DATA_VERSION = 2;
const STORAGE_KEY = 'habitos.v1';   // nombre histórico: no cambiar (ahí están los datos del navegador)
const IS_APP = typeof window.NL_PORT !== 'undefined' && typeof window.Neutralino !== 'undefined';

/* ---------------------------- Catálogos ---------------------------- */
const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY_SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];          // índice = getDay()
const DAY_ABBR = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];                          // la semana empieza el lunes
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const COLORS = ['#7c5cff', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#eab308', '#f97316', '#ef4444', '#ec4899', '#a855f7'];
const EMOJIS = ['💧', '📚', '🧘', '🏋️', '🏃', '🚶', '🥗', '🍎', '😴', '✍️', '🎸', '💊', '🚭', '📵', '🧹', '💻', '🙏', '🌱', '🗣️', '🧠', '🦷', '☕', '🍬', '🛏️'];

const THEMES = {
  clasico: {
    name: 'Clásico',
    light: { bg: '#f6f6f8', surface: '#ffffff', surface2: '#f0f0f4', text: '#1c1c22', muted: '#6b6b78', border: '#e3e3ea' },
    dark:  { bg: '#121214', surface: '#1c1c20', surface2: '#26262b', text: '#ececf1', muted: '#9a9aa6', border: '#2e2e35' },
  },
  medianoche: {
    name: 'Medianoche',
    light: { bg: '#eef2fb', surface: '#ffffff', surface2: '#e6ecf8', text: '#16203a', muted: '#5f6b86', border: '#d6deef' },
    dark:  { bg: '#0b1020', surface: '#131a2e', surface2: '#1b2440', text: '#e6ebff', muted: '#8f9bbd', border: '#24304f' },
  },
  bosque: {
    name: 'Bosque',
    light: { bg: '#f1f6f1', surface: '#ffffff', surface2: '#e7f0e8', text: '#16261a', muted: '#5d7263', border: '#d5e4d7' },
    dark:  { bg: '#0e1510', surface: '#162019', surface2: '#1e2b22', text: '#e3efe5', muted: '#8ea596', border: '#26372b' },
  },
  arena: {
    name: 'Arena',
    light: { bg: '#faf6ef', surface: '#fffdf9', surface2: '#f3ece0', text: '#2a2118', muted: '#7a6c5c', border: '#e8dfd0' },
    dark:  { bg: '#17130e', surface: '#211b14', surface2: '#2b241b', text: '#f2e9dc', muted: '#a8998a', border: '#3a3025' },
  },
  rosa: {
    name: 'Atardecer',
    light: { bg: '#fbf3f5', surface: '#ffffff', surface2: '#f6e8ec', text: '#2b1820', muted: '#7d6069', border: '#eedbe1' },
    dark:  { bg: '#170d11', surface: '#22141a', surface2: '#2d1b23', text: '#f6e6ec', muted: '#ad8f99', border: '#3b2630' },
  },
  oceano: {
    name: 'Océano',
    light: { bg: '#eff8f8', surface: '#ffffff', surface2: '#e2f1f1', text: '#10292b', muted: '#557073', border: '#d0e5e6' },
    dark:  { bg: '#071617', surface: '#0e2224', surface2: '#152d30', text: '#dff3f3', muted: '#86a8aa', border: '#1d3a3d' },
  },
  grafito: {
    name: 'Grafito',
    light: { bg: '#f4f4f4', surface: '#ffffff', surface2: '#ebebeb', text: '#171717', muted: '#666666', border: '#dddddd' },
    dark:  { bg: '#0a0a0a', surface: '#161616', surface2: '#222222', text: '#f0f0f0', muted: '#9b9b9b', border: '#2c2c2c' },
  },
};

/** Momentos del día para agrupar los hábitos en la pantalla Hoy */
const SLOTS = [
  { id: 'morning', label: 'Mañana', icon: '🌅' },
  { id: 'afternoon', label: 'Tarde', icon: '☀️' },
  { id: 'evening', label: 'Noche', icon: '🌙' },
  { id: 'any', label: 'En cualquier momento', icon: '🕐' },
];

const MOODS = [
  { v: 1, e: '😞', l: 'Muy mal' },
  { v: 2, e: '😕', l: 'Mal' },
  { v: 3, e: '😐', l: 'Normal' },
  { v: 4, e: '🙂', l: 'Bien' },
  { v: 5, e: '😄', l: 'Muy bien' },
];

/** Ideas rápidas para crear hábitos */
const TEMPLATES = [
  { name: 'Tomar agua', emoji: '💧', type: 'count', target: 8, unit: 'vasos', color: '#3b82f6' },
  { name: 'Leer', emoji: '📚', type: 'count', target: 20, unit: 'minutos', step: 5, color: '#a855f7', timeOfDay: 'evening' },
  { name: 'Meditar', emoji: '🧘', type: 'check', color: '#10b981', timeOfDay: 'morning' },
  { name: 'Caminar', emoji: '🚶', type: 'count', target: 30, unit: 'minutos', step: 5, color: '#84cc16', timeOfDay: 'afternoon' },
  { name: 'Gimnasio', emoji: '🏋️', type: 'check', freq: 'days', days: [1, 3, 5], color: '#f97316', timeOfDay: 'afternoon' },
  { name: 'Dormir 8 horas', emoji: '😴', type: 'check', color: '#6366f1', timeOfDay: 'evening' },
  { name: 'Comer fruta', emoji: '🍎', type: 'count', target: 2, unit: 'frutas', color: '#ef4444' },
  { name: 'Practicar inglés', emoji: '🗣️', type: 'count', target: 15, unit: 'minutos', step: 5, color: '#06b6d4' },
  { name: 'Escribir un diario', emoji: '✍️', type: 'check', color: '#eab308', timeOfDay: 'evening' },
  { name: 'Tender la cama', emoji: '🛏️', type: 'check', color: '#ec4899', timeOfDay: 'morning' },
  { name: 'Agradecer 3 cosas', emoji: '🙏', type: 'check', color: '#a855f7', timeOfDay: 'evening' },
  { name: 'Llamar a la familia', emoji: '📞', type: 'check', freq: 'weekly', times: 2, color: '#ec4899' },
  { name: 'No fumar', emoji: '🚭', type: 'check', goal: 'quit', color: '#10b981' },
  { name: 'Sin celular antes de dormir', emoji: '📵', type: 'check', goal: 'quit', color: '#7c5cff', timeOfDay: 'evening' },
  { name: 'Sin dulces', emoji: '🍬', type: 'check', goal: 'quit', color: '#ec4899' },
  { name: 'Máximo 2 cafés', emoji: '☕', type: 'count', goal: 'quit', target: 2, unit: 'cafés', color: '#f97316' },
];

/** Frases propias para la pantalla Hoy (una por día) */
const PHRASES = [
  'Lo que hacés todos los días pesa más que lo que hacés de vez en cuando.',
  'No hace falta ser perfecto: alcanza con no abandonar.',
  'Un día malo no borra una buena racha. Mañana se vuelve.',
  'Empezá chiquito: dos minutos también cuentan.',
  'La motivación te hace arrancar; el hábito te hace seguir.',
  'Hoy es un buen día para sumar un tilde.',
  'Si fallaste ayer, que hoy no sea el segundo.',
  'Lo importante no es la meta, es volver a aparecer.',
  'Pasos chicos, todos los días, hacen cambios grandes.',
  'Tu yo de mañana te va a agradecer lo que hagas hoy.',
  'Constancia le gana a intensidad.',
  'Mirá lo que hiciste, no solo lo que te faltó.',
  'Descansar también es parte del plan.',
  'No te compares con nadie: compará tu hoy con tu ayer.',
  'El progreso lento sigue siendo progreso.',
  'Lo difícil es empezar; lo demás es repetir.',
  'Celebrá las rachas, pero celebrá más cuando volvés.',
  'Una buena mañana empieza la noche anterior.',
  'Hacelo aunque sea en versión mini. Cuenta igual.',
  'Cada día es una página nueva del registro.',
];

/** Logros. metric = dato de achievementContext(); target = valor a alcanzar */
const ACHIEVEMENTS = [
  { id: 'primer-habito', icon: '🌱', name: 'Primer paso', desc: 'Creaste tu primer hábito.', metric: 'habits', target: 1 },
  { id: 'primer-check', icon: '✅', name: '¡Arrancamos!', desc: 'Completaste un hábito por primera vez.', metric: 'total', target: 1 },
  { id: 'dia-perfecto', icon: '⭐', name: 'Día perfecto', desc: 'Completaste todos tus hábitos de un día.', metric: 'perfectDays', target: 1 },
  { id: 'racha-3', icon: '🔥', name: 'En marcha', desc: 'Llegaste a una racha de 3 días en un hábito.', metric: 'bestStreak', target: 3 },
  { id: 'racha-7', icon: '📅', name: 'Una semana', desc: 'Racha de 7 días seguidos en un hábito.', metric: 'bestStreak', target: 7 },
  { id: 'semana-perfecta', icon: '🏅', name: 'Semana perfecta', desc: '7 días perfectos seguidos.', metric: 'bestPerfect', target: 7 },
  { id: 'racha-21', icon: '🧠', name: 'Se está formando', desc: 'Racha de 21 días en un hábito.', metric: 'bestStreak', target: 21 },
  { id: 'racha-30', icon: '🗓️', name: 'Un mes entero', desc: 'Racha de 30 días en un hábito.', metric: 'bestStreak', target: 30 },
  { id: 'racha-66', icon: '💎', name: 'Hábito formado', desc: 'Racha de 66 días: ya es parte de tu rutina.', metric: 'bestStreak', target: 66 },
  { id: 'racha-100', icon: '💯', name: 'Centenario', desc: 'Racha de 100 días en un hábito.', metric: 'bestStreak', target: 100 },
  { id: 'racha-365', icon: '👑', name: 'Un año', desc: 'Racha de 365 días en un hábito.', metric: 'bestStreak', target: 365 },
  { id: 'total-50', icon: '💪', name: 'Constancia', desc: '50 hábitos completados en total.', metric: 'total', target: 50 },
  { id: 'total-100', icon: '🚀', name: 'Cien', desc: '100 hábitos completados en total.', metric: 'total', target: 100 },
  { id: 'total-500', icon: '🏆', name: 'Imparable', desc: '500 hábitos completados en total.', metric: 'total', target: 500 },
  { id: 'total-1000', icon: '🌟', name: 'Leyenda', desc: '1000 hábitos completados en total.', metric: 'total', target: 1000 },
  { id: 'animo-7', icon: '📝', name: 'Diario personal', desc: 'Registraste cómo fue tu día 7 veces.', metric: 'moodDays', target: 7 },
  { id: 'coleccion-5', icon: '🎯', name: 'Coleccionista', desc: 'Tenés 5 hábitos activos.', metric: 'habits', target: 5 },
];

/* ---------------------------- Fechas ---------------------------- */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const isKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && keyOf(parseKey(k)) === k;
const isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const daysBetween = (a, b) => Math.round((b - a) / 864e5);
const minutesOf = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const dateLabel = d => `${cap(DAY_NAMES[d.getDay()])} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
const shortDate = d => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;

/* ---------------------------- Utilidades ---------------------------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pct = x => x == null ? '—' : Math.round(x * 100) + '%';
const fmtNum = n => Number.isInteger(n) ? String(n) : n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const plural = (n, weekly) => weekly ? (n === 1 ? 'semana' : 'semanas') : (n === 1 ? 'día' : 'días');

function luminance(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return 0.5;
  const v = parseInt(m[1], 16);
  const ch = [v >> 16 & 255, v >> 8 & 255, v & 255].map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2];
}

/* ---------------------------- Estado ---------------------------- */
function defaultSettings() {
  return {
    mode: 'system', theme: 'clasico', accent: '#7c5cff', name: '', zoom: 1,
    celebrations: true, sounds: true, notifications: true, summaryTime: '',
    closeToTray: false, autostart: false, backupFolder: '', todayView: 'day', checkUpdates: true,
  };
}

function defaultState() {
  return {
    version: DATA_VERSION, habits: [], log: {}, skips: {}, days: {}, achievements: {}, pauses: [],
    settings: defaultSettings(),
    meta: { achievementsInit: false, lastSeenVersion: '', trayHintShown: false, lastWeekReview: '', lastYearReview: '', updateDismissed: '' },
  };
}

function cleanSettings(x) {
  const d = defaultSettings();
  const s = { ...d, ...(x && typeof x === 'object' ? x : {}) };
  return {
    mode: ['light', 'dark', 'system'].includes(s.mode) ? s.mode : d.mode,
    theme: THEMES[s.theme] ? s.theme : d.theme,
    accent: /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent.toLowerCase() : d.accent,
    name: String(s.name || '').trim().slice(0, 30),
    zoom: [0.9, 1, 1.15].includes(Number(s.zoom)) ? Number(s.zoom) : 1,
    celebrations: s.celebrations !== false,
    sounds: s.sounds !== false,
    notifications: s.notifications !== false,
    summaryTime: isTime(s.summaryTime) ? s.summaryTime : '',
    closeToTray: !!s.closeToTray,
    autostart: !!s.autostart && !!s.closeToTray,
    backupFolder: typeof s.backupFolder === 'string' ? s.backupFolder.trim().slice(0, 260) : '',
    todayView: s.todayView === 'week' ? 'week' : 'day',
    checkUpdates: s.checkUpdates !== false,
  };
}

function cleanHabit(h) {
  if (!h || typeof h !== 'object' || !h.id || !String(h.name || '').trim()) return null;
  const type = h.type === 'count' ? 'count' : 'check';
  const goal = h.goal === 'quit' ? 'quit' : 'build';
  let freq = ['daily', 'days', 'weekly'].includes(h.freq) ? h.freq : 'daily';
  if (goal === 'quit' && freq === 'weekly') freq = 'daily';   // "evitar" se mide día a día
  const rawTarget = Number(h.target), rawStep = Number(h.step);
  const createdAt = isKey(h.createdAt) ? h.createdAt : keyOf(today());
  const target = type === 'check' ? 1
    : goal === 'quit' ? clamp(Number.isFinite(rawTarget) ? rawTarget : 1, 0, 100000)
    : clamp(rawTarget > 0 ? rawTarget : 1, 0.01, 100000);
  const days = Array.isArray(h.days)
    ? [...new Set(h.days.map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
    : [];
  return {
    id: String(h.id),
    name: String(h.name).trim().slice(0, 60),
    emoji: String(h.emoji || '').trim().slice(0, 8),
    color: /^#[0-9a-f]{6}$/i.test(h.color) ? h.color.toLowerCase() : COLORS[0],
    type, goal, target,
    unit: type === 'count' ? String(h.unit || '').trim().slice(0, 20) : '',
    step: type === 'count' ? clamp(rawStep > 0 ? rawStep : 1, 0.01, 100000) : 1,
    freq,
    days: freq === 'days' && !days.length ? [1, 2, 3, 4, 5] : days,
    times: clamp(Math.round(Number(h.times) || 1), 1, 7),
    timeOfDay: SLOTS.some(s => s.id === h.timeOfDay) ? h.timeOfDay : 'any',
    reminder: isTime(h.reminder) ? h.reminder : '',
    why: String(h.why || '').trim().slice(0, 140),
    saving: goal === 'quit' && Number(h.saving) > 0 ? Math.round(clamp(Number(h.saving), 0, 10000000) * 100) / 100 : 0,
    createdAt,
    ...cleanChallenge(h, freq, createdAt),
    archived: !!h.archived,
  };
}

/** Retos: cumplir un hábito N días (no hace falta que sean seguidos). Solo para hábitos diarios o de días específicos. */
const CHALLENGES = [7, 21, 30, 66, 100];
function cleanChallenge(h, freq, createdAt) {
  const n = Number(h.challenge);
  if (freq === 'weekly' || !CHALLENGES.includes(n)) return { challenge: 0, challengeFrom: '', challengeDone: '' };
  const from = isKey(h.challengeFrom) && h.challengeFrom >= createdAt ? h.challengeFrom : createdAt;
  return { challenge: n, challengeFrom: from, challengeDone: isKey(h.challengeDone) && h.challengeDone >= from ? h.challengeDone : '' };
}

/** Valida y completa datos que vienen del disco, del navegador o de un archivo importado. */
function normalize(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.habits)) throw new Error('Formato inválido');
  const out = defaultState();
  const ids = new Set();
  for (const raw of s.habits) {
    const h = cleanHabit(raw);
    if (h && !ids.has(h.id)) { ids.add(h.id); out.habits.push(h); }
  }
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (obj(s.log)) {
    for (const [k, day] of Object.entries(s.log)) {
      if (!isKey(k) || !obj(day)) continue;
      for (const [id, v] of Object.entries(day)) {
        const n = Math.round(Number(v) * 100) / 100;
        if (ids.has(id) && Number.isFinite(n) && n > 0) (out.log[k] ||= {})[id] = n;
      }
    }
  }
  if (obj(s.skips)) {
    for (const [k, day] of Object.entries(s.skips)) {
      if (!isKey(k) || !obj(day)) continue;
      for (const [id, v] of Object.entries(day)) if (ids.has(id) && v) (out.skips[k] ||= {})[id] = 1;
    }
  }
  if (obj(s.days)) {
    for (const [k, v] of Object.entries(s.days)) {
      if (!isKey(k) || !obj(v)) continue;
      const e = {};
      const mood = Number(v.mood);
      if (Number.isInteger(mood) && mood >= 1 && mood <= 5) e.mood = mood;
      if (typeof v.note === 'string' && v.note.trim()) e.note = v.note.slice(0, 2000);
      if (Object.keys(e).length) out.days[k] = e;
    }
  }
  if (obj(s.achievements)) {
    for (const [id, k] of Object.entries(s.achievements)) if (isKey(k)) out.achievements[id] = k;
  }
  if (Array.isArray(s.pauses)) {
    out.pauses = s.pauses.filter(p => p && isKey(p.from) && isKey(p.to) && p.from <= p.to).slice(0, 200)
      .map(p => ({ from: p.from, to: p.to })).sort((a, b) => a.from.localeCompare(b.from));
  }
  out.settings = cleanSettings(s.settings);
  if (obj(s.meta)) {
    out.meta.achievementsInit = !!s.meta.achievementsInit;
    out.meta.lastSeenVersion = typeof s.meta.lastSeenVersion === 'string' ? s.meta.lastSeenVersion.slice(0, 20) : '';
    out.meta.trayHintShown = !!s.meta.trayHintShown;
    out.meta.lastWeekReview = isKey(s.meta.lastWeekReview) ? s.meta.lastWeekReview : '';
    out.meta.lastYearReview = /^\d{4}$/.test(String(s.meta.lastYearReview || '')) ? String(s.meta.lastYearReview) : '';
    out.meta.updateDismissed = /^\d+\.\d+\.\d+\|\d{4}-\d{2}-\d{2}$/.test(String(s.meta.updateDismissed || '')) ? String(s.meta.updateDismissed) : '';
  }
  return out;
}

let state = defaultState();

/* ---------------------------- Lógica de hábitos ---------------------------- */
const activeHabits = () => state.habits.filter(h => !h.archived);
const habitById = id => state.habits.find(h => h.id === id);
const isQuit = h => h.goal === 'quit';
const getVal = (h, k) => state.log[k]?.[h.id] || 0;
const isSkipped = (h, k) => !!state.skips[k]?.[h.id];

/* ---------------------------- Vacaciones (pausas) ----------------------------
   Una pausa es un rango de fechas en el que los hábitos (salvo los "a evitar") no cuentan:
   no cortan rachas ni mandan avisos. Si igual hacés uno, suma como cualquier día. */
const pauseOn = k => state.pauses.find(p => k >= p.from && k <= p.to) || null;
/** ¿Ese día el hábito no cuenta? Saltado a mano, o en pausa y sin hacer. */
const isOff = (h, k) => isSkipped(h, k) || (!isQuit(h) && h.freq !== 'weekly' && !!pauseOn(k) && !isDone(h, k));
const MAX_PAUSE_DAYS = 180;

/** Agrega una pausa (la une con las que se superponen o se tocan). Devuelve false si las fechas no sirven. */
function addPause(from, to) {
  resetStatsCache();
  if (!isKey(from) || !isKey(to) || from > to || daysBetween(parseKey(from), parseKey(to)) >= MAX_PAUSE_DAYS) return false;
  let p = { from, to };
  const rest = [];
  for (const q of state.pauses) {
    const touches = q.from <= keyOf(addDays(parseKey(p.to), 1)) && keyOf(addDays(parseKey(p.from), -1)) <= q.to;
    if (touches) p = { from: q.from < p.from ? q.from : p.from, to: q.to > p.to ? q.to : p.to };
    else rest.push(q);
  }
  state.pauses = [...rest, p].sort((a, b) => a.from.localeCompare(b.from));
  return true;
}

/** Termina una pausa hoy: si ya había empezado, los días pasados quedan en pausa; si era a futuro, se borra. */
function endPause(from) {
  resetStatsCache();
  const p = state.pauses.find(q => q.from === from);
  if (!p) return;
  const y = keyOf(addDays(today(), -1));
  state.pauses = state.pauses.filter(q => q !== p);
  if (p.from <= y) state.pauses.push({ from: p.from, to: p.to < y ? p.to : y });
  state.pauses.sort((a, b) => a.from.localeCompare(b.from));
}

/** Pausas que siguen vigentes o están por venir */
const upcomingPauses = () => state.pauses.filter(p => p.to >= keyOf(today()));

/** ¿Se cumplió el hábito ese día? En los hábitos "a evitar", cumplir = no recaer / no pasarse del máximo. */
function isDone(h, k) {
  const v = getVal(h, k);
  if (isQuit(h)) return h.type === 'check' ? v < 1 : v <= h.target + 1e-9;
  return h.type === 'check' ? v >= 1 : v >= h.target - 1e-9;
}

function progress(h, k) {
  if (isQuit(h) || h.type === 'check') return isDone(h, k) ? 1 : 0;
  return Math.min(1, getVal(h, k) / h.target);
}

function setVal(h, k, v) {
  resetStatsCache();
  v = Math.max(0, Math.round(v * 100) / 100);
  if (v > 0) {
    (state.log[k] ||= {})[h.id] = v;
    if (k < h.createdAt) h.createdAt = k;                 // marcar días anteriores amplía el historial
    if (!isQuit(h) && isSkipped(h, k)) setSkip(h, k, false);
  } else if (state.log[k]) {
    delete state.log[k][h.id];
    if (!Object.keys(state.log[k]).length) delete state.log[k];
  }
}

function setSkip(h, k, on) {
  resetStatsCache();
  if (on) (state.skips[k] ||= {})[h.id] = 1;
  else if (state.skips[k]) {
    delete state.skips[k][h.id];
    if (!Object.keys(state.skips[k]).length) delete state.skips[k];
  }
}

function isScheduled(h, date) {
  if (h.freq === 'days') return h.days.includes(date.getDay());
  return true; // 'daily' y 'weekly' se pueden marcar cualquier día
}

/** ¿Cuenta este hábito para el % diario de esa fecha? (los semanales se miden por semana) */
function isTracked(h, date) {
  const k = keyOf(date);
  return h.freq !== 'weekly' && k >= h.createdAt && isScheduled(h, date) && !isOff(h, k);
}

/** Hábitos que se pueden saltar ese día (pendientes, sin saltar todavía y que cuentan para el día) */
const skippableOn = (date) => {
  const k = keyOf(date);
  return activeHabits().filter(h =>
    !isQuit(h) && h.freq !== 'weekly' && isScheduled(h, date) && k >= h.createdAt && !isDone(h, k) && !isOff(h, k));
};

function setDayOff(k, on) {
  resetStatsCache();
  const date = parseKey(k);
  if (on) for (const h of skippableOn(date)) setSkip(h, k, true);
  else delete state.skips[k];
}

function pausedDaysInWeek(ws) {
  let n = 0;
  for (let i = 0; i < 7; i++) if (pauseOn(keyOf(addDays(ws, i)))) n++;
  return n;
}

function weekCount(h, ws) {
  const t = today(); let n = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d > t) break; if (isDone(h, keyOf(d))) n++; }
  return n;
}

/** Secuencia de períodos (días o semanas) desde que existe el hábito.
    pending = período actual que todavía se puede cumplir (no rompe la racha). */
function periods(h) {
  const t = today(), tk = keyOf(t), res = [];
  if (h.freq === 'weekly') {
    const cur = keyOf(weekStart(t));
    for (let w = weekStart(parseKey(h.createdAt)); w <= t; w = addDays(w, 7)) {
      const ok = weekCount(h, w) >= h.times;
      // Una semana con 3 días o más de vacaciones no corta la racha semanal
      if (!ok && keyOf(w) !== cur && pausedDaysInWeek(w) >= 3) continue;
      res.push({ ok, pending: keyOf(w) === cur && !ok, date: w });
    }
  } else {
    for (let d = parseKey(h.createdAt); d <= t; d = addDays(d, 1)) {
      if (!isScheduled(h, d)) continue;
      const k = keyOf(d);
      if (isOff(h, k)) continue;                         // un día saltado (o en pausa y sin hacer) no suma ni corta la racha
      const ok = isDone(h, k);
      res.push({ ok, pending: k === tk && !ok && !isQuit(h), date: d });
    }
  }
  return res;
}

function streakOf(seq) {
  let best = 0, run = 0;
  for (const p of seq) {
    if (p.ok) { run++; best = Math.max(best, run); }
    else if (!p.pending) run = 0;
  }
  return { current: run, best };
}

/** Rachas "redondas" que merecen un festejo (en días, o en semanas para los hábitos semanales). */
const STREAK_MILESTONES = [7, 14, 21, 30, 50, 66, 100, 150, 200, 250, 300, 365, 500, 730, 1000];
const WEEK_MILESTONES = [4, 8, 12, 26, 52, 104];
/** Devuelve la racha nueva si al marcar se llegó justo a un número redondo (si no, null). */
function streakMilestone(before, after, weekly = false) {
  return after > before && (weekly ? WEEK_MILESTONES : STREAK_MILESTONES).includes(after) ? after : null;
}
const currentStreak = h => habitStats(h).current;

/** Avance de un reto: días cumplidos desde que empezó (sin contar saltados ni vacaciones). null si no tiene reto. */
function challengeProgress(h) {
  if (!h.challenge) return null;
  const t = today();
  let done = 0;
  for (let d = parseKey(h.challengeFrom); d <= t && done < h.challenge; d = addDays(d, 1)) {
    const k = keyOf(d);
    if (isScheduled(h, d) && !isOff(h, k) && isDone(h, k)) done++;
  }
  return { done, target: h.challenge, complete: done >= h.challenge, won: h.challengeDone };
}

/** Marca los retos que se acaban de completar (y devuelve esos hábitos). Si hoy se desmarca lo que lo
 *  completó, el reto vuelve a quedar abierto para festejarlo de nuevo cuando se complete. */
function checkChallenges() {
  const tk = keyOf(today()), fresh = [];
  let changed = false;
  for (const h of activeHabits()) {
    if (!h.challenge) continue;
    const p = challengeProgress(h);
    if (!h.challengeDone && p.complete) { h.challengeDone = tk; fresh.push(h); changed = true; }
    else if (h.challengeDone === tk && !p.complete) { h.challengeDone = ''; changed = true; }
  }
  if (changed) resetStatsCache();
  return fresh;
}

/** Números grandes con puntos de miles (1.240) y plata ($291.000) */
const fmtBig = n => Math.round(n).toLocaleString('es-AR');
const fmtMoney = n => '$' + fmtBig(n);
/** Plata ahorrada con un hábito "a evitar": días sin recaer × lo que se gastaba por día */
const savedMoney = (h, s = habitStats(h)) => isQuit(h) && h.saving > 0 ? s.total * h.saving : 0;
/** Total acumulado de un hábito con cantidad (en horas si se mide en minutos y ya suma bastante) */
function totalText(h) {
  let sum = 0;
  for (const day of Object.values(state.log)) if (h.id in day) sum += day[h.id];
  return amountText(h, sum);
}
function amountText(h, sum) {
  if (/^min/i.test(h.unit.trim()) && sum >= 120) return `${fmtNum(Math.round(sum / 6) / 10)} horas`;
  return `${sum >= 1000 ? fmtBig(sum) : fmtNum(Math.round(sum * 100) / 100)} ${h.unit}`.trim();
}

/* ---------------------------- Caché de estadísticas ----------------------------
   habitStats recorre toda la historia del hábito y se usa muchas veces por pantalla.
   Para que Dailio siga rápido con años de datos, cada resultado se guarda hasta el próximo
   cambio (marcar, saltar, pausas, guardar) o hasta que cambia el día o los datos enteros. */
let statsCache = new WeakMap(), statsCacheDay = '', statsCacheState = null, perfectCache = null;
function resetStatsCache() { statsCache = new WeakMap(); perfectCache = null; }
function checkStatsCache() {
  const day = keyOf(today());
  if (day !== statsCacheDay || state !== statsCacheState) { resetStatsCache(); statsCacheDay = day; statsCacheState = state; }
}

function habitStats(h) {
  checkStatsCache();
  let s = statsCache.get(h);
  if (!s) { s = computeHabitStats(h); statsCache.set(h, s); }
  return s;
}

function computeHabitStats(h) {
  const seq = periods(h);
  const { current, best } = streakOf(seq);
  const t = today();
  const from = h.freq === 'weekly' ? addDays(weekStart(t), -7 * 7) : addDays(t, -29);
  const recent = seq.filter(p => p.date >= from && !p.pending);
  const rate = recent.length ? recent.filter(p => p.ok).length / recent.length : null;
  let total = 0, sum30 = 0;
  if (isQuit(h)) total = seq.filter(p => p.ok).length;
  const from30 = keyOf(addDays(t, -29));
  for (const k in state.log) {
    const day = state.log[k];
    if (!(h.id in day)) continue;
    if (!isQuit(h) && isDone(h, k)) total++;
    if (k >= from30) sum30 += day[h.id];
  }
  return Object.freeze({ current, best, rate, total, avg30: sum30 / 30, weekly: h.freq === 'weekly', periods: seq.length, challenge: challengeProgress(h) });
}

/** % de hábitos diarios cumplidos en una fecha (null si no había ninguno para ese día) */
function dayRate(date) {
  const k = keyOf(date);
  const list = activeHabits().filter(h => isTracked(h, date));
  if (!list.length) return null;
  return list.filter(h => isDone(h, k)).length / list.length;
}

/** Cumplimiento entre dos fechas (incluidas). Lo pendiente de hoy no cuenta en contra. */
function rateBetween(from, to, habits = activeHabits()) {
  const tk = keyOf(today());
  let done = 0, due = 0;
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    const k = keyOf(d);
    for (const h of habits) {
      if (!isTracked(h, d)) continue;
      const ok = isDone(h, k);
      if (k === tk && !ok && !isQuit(h)) continue;
      due++; if (ok) done++;
    }
  }
  return due ? done / due : null;
}

function earliestStart(habits = activeHabits()) {
  const t = keyOf(today());
  return parseKey(habits.reduce((m, h) => h.createdAt < m ? h.createdAt : m, t));
}

/** Racha de días perfectos (100% de los hábitos diarios) y cantidad de días perfectos */
function perfectDays() {
  checkStatsCache();
  if (perfectCache) return perfectCache;
  const t = today(), seq = [];
  if (!activeHabits().length) return (perfectCache = Object.freeze({ current: 0, best: 0, count: 0 }));
  for (let d = earliestStart(); d <= t; d = addDays(d, 1)) {
    const r = dayRate(d); if (r == null) continue;
    seq.push({ ok: r >= 1, pending: keyOf(d) === keyOf(t) && r < 1, date: d });
  }
  return (perfectCache = Object.freeze({ ...streakOf(seq), count: seq.filter(p => p.ok).length }));
}

function overallStats() {
  const habits = activeHabits(), t = today();
  if (!habits.length) return { current: 0, best: 0, rate: null, total: 0, todayRate: null, perfect: 0 };
  const p = perfectDays();
  const total = habits.reduce((n, h) => n + habitStats(h).total, 0);
  return { current: p.current, best: p.best, perfect: p.count, rate: rateBetween(addDays(t, -29), t), total, todayRate: dayRate(t) };
}

/** Cumplimiento semana por semana (las últimas n semanas) */
function weeklyTrend(n = 12, h = null) {
  const t = today(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const ws = addDays(weekStart(t), -7 * i);
    const we = addDays(ws, 6) > t ? t : addDays(ws, 6);
    let rate;
    if (h && h.freq === 'weekly') {
      rate = keyOf(we) < keyOf(weekStart(parseKey(h.createdAt))) ? null : Math.min(1, weekCount(h, ws) / h.times);
    } else {
      rate = rateBetween(ws, we, h ? [h] : activeHabits());
    }
    out.push({ ws, rate });
  }
  return out;
}

/** Cumplimiento por día de la semana (últimas `days` jornadas) */
function weekdayRates(habits, days = 84) {
  const t = today(), acc = Array.from({ length: 7 }, () => ({ done: 0, due: 0 }));
  for (let i = 0; i < days; i++) {
    const d = addDays(t, -i), k = keyOf(d);
    for (const h of habits) {
      if (k < h.createdAt || !isScheduled(h, d) || isOff(h, k)) continue;
      const ok = isDone(h, k);
      if (i === 0 && !ok && !isQuit(h)) continue;
      acc[d.getDay()].due++; if (ok) acc[d.getDay()].done++;
    }
  }
  return acc.map(a => a.due ? a.done / a.due : null);
}

/** Cómo viene un hábito en la semana que empieza en `ws` (para la vista Semana).
 *  Semanales: { done: veces, due: meta }. El resto: días cumplidos de los que ya tocaban
 *  (lo de hoy cuenta solo si ya está hecho; los saltados y las vacaciones no cuentan). */
function weekProgress(h, ws) {
  if (h.freq === 'weekly') return { done: weekCount(h, ws), due: h.times };
  const tk = keyOf(today());
  let done = 0, due = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), k = keyOf(d);
    if (k > tk || k < h.createdAt || !isScheduled(h, d) || isOff(h, k)) continue;
    const ok = isDone(h, k);
    if (k === tk && !ok && !isQuit(h)) continue;
    due++; if (ok) done++;
  }
  return { done, due };
}

/* ---------------------------- Ánimo y notas del día ---------------------------- */
const dayEntry = k => state.days[k] || {};

function setMood(k, v) {
  const e = { ...dayEntry(k) };
  if (e.mood === v || !v) delete e.mood; else e.mood = v;
  if (Object.keys(e).length) state.days[k] = e; else delete state.days[k];
}

function setNote(k, text) {
  const e = { ...dayEntry(k) };
  const t = String(text || '').slice(0, 2000);
  if (t.trim()) e.note = t; else delete e.note;
  if (Object.keys(e).length) state.days[k] = e; else delete state.days[k];
}

function moodSeries(n = 30) {
  const t = today(), out = [];
  for (let i = n - 1; i >= 0; i--) { const d = addDays(t, -i); out.push({ d, mood: dayEntry(keyOf(d)).mood || null }); }
  return out;
}

/** Para cada hábito: ánimo promedio los días que se cumplió vs. los que no (últimos 90 días) */
function moodCorrelations() {
  const t = today(), res = [];
  for (const h of activeHabits()) {
    if (h.freq === 'weekly') continue;
    const yes = [], no = [];
    for (let i = 1; i <= 90; i++) {                      // desde ayer: el día de hoy todavía no terminó
      const d = addDays(t, -i), k = keyOf(d), mood = dayEntry(k).mood;
      if (!mood || !isTracked(h, d)) continue;
      (isDone(h, k) ? yes : no).push(mood);
    }
    if (yes.length >= 4 && no.length >= 4) {
      const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
      res.push({ habit: h, diff: avg(yes) - avg(no), yes: yes.length, no: no.length });
    }
  }
  return res.sort((a, b) => b.diff - a.diff);
}

/** Últimos días con nota o ánimo (los más nuevos primero) */
function recentEntries(n = 8) {
  return Object.entries(state.days)
    .filter(([k, e]) => isKey(k) && (e.note || e.mood))
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, n)
    .map(([k, e]) => ({ k, mood: e.mood || null, note: e.note || '' }));
}

/* ---------------------------- Resumen de la semana pasada ---------------------------- */
/** Datos de la semana anterior (lunes a domingo). null si no hay nada para contar. */
function weekReview() {
  const ws = addDays(weekStart(today()), -7), we = addDays(ws, 6), wek = keyOf(we);
  const habits = activeHabits().filter(h => h.createdAt <= wek);
  const rate = rateBetween(ws, we, habits);
  if (rate == null) return null;
  let perfect = 0, moods = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(ws, i), r = dayRate(d), mood = dayEntry(keyOf(d)).mood;
    if (r != null && r >= 1) perfect++;
    if (mood) moods.push(mood);
  }
  const ranked = habits.map(h => ({
    h, rate: h.freq === 'weekly' ? Math.min(1, weekCount(h, ws) / h.times) : rateBetween(ws, we, [h]),
  })).filter(x => x.rate != null).sort((a, b) => b.rate - a.rate);
  const prev = rateBetween(addDays(ws, -7), addDays(ws, -1), habits);
  return {
    ws, we, rate, prev, perfect,
    best: ranked[0] || null,
    mood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
  };
}

/* ---------------------------- Mes a mes y "Tu año en Dailio" ---------------------------- */
/** Cumplimiento de cada uno de los últimos n meses: [{ m, y, rate }] (rate null si no había nada que cumplir). */
function monthlyRates(h = null, n = 12) {
  const t = today(), out = [];
  const seq = h ? periods(h).filter(p => !p.pending) : null;
  for (let i = n - 1; i >= 0; i--) {
    const ms = new Date(t.getFullYear(), t.getMonth() - i, 1), me = new Date(t.getFullYear(), t.getMonth() - i + 1, 0);
    const to = me > t ? t : me;
    let rate;
    if (h) {
      const ps = seq.filter(p => p.date >= ms && p.date <= to);
      rate = ps.length ? ps.filter(p => p.ok).length / ps.length : null;
    } else rate = rateBetween(ms, to);
    out.push({ m: ms.getMonth(), y: ms.getFullYear(), rate });
  }
  return out;
}

/** Años con datos, del más viejo al actual */
function reviewYears() {
  if (!state.habits.length) return [];
  const a = earliestStart(state.habits).getFullYear(), b = today().getFullYear(), out = [];
  for (let y = Math.min(a, b); y <= b; y++) out.push(y);
  return out;
}

/** El año que conviene mostrar en el resumen: diciembre → este año; enero → el anterior. */
function reviewSeasonYear(d = today()) {
  if (d.getMonth() === 11) return d.getFullYear();
  if (d.getMonth() === 0) return d.getFullYear() - 1;
  return null;
}

/** Resumen de un año (hasta hoy si es el año en curso). null si ese año no tiene nada para contar. */
function yearReview(y = today().getFullYear()) {
  const t = today(), habits = activeHabits();
  const first = new Date(y, 0, 1), last = new Date(y, 11, 31);
  if (first > t || !state.habits.length) return null;
  const to = last < t ? last : t;
  const start = new Date(Math.max(first.getTime(), earliestStart(state.habits).getTime()));   // si empezaste a mitad de año
  const yk = keyOf(first), tk = keyOf(to), inYear = k => k >= yk && k <= tk;
  const byId = new Map(state.habits.map(h => [h.id, h]));

  // Veces cumplidas, días activos y cantidades (cuentan también los hábitos archivados: lo hiciste igual)
  let done = 0;
  const activeDays = new Set(), sums = new Map();
  for (const k in state.log) {
    if (!inYear(k)) continue;
    for (const id in state.log[k]) {
      const h = byId.get(id);
      if (!h || isQuit(h)) continue;
      if (isDone(h, k)) { done++; activeDays.add(k); }
      if (h.type === 'count') sums.set(h, (sums.get(h) || 0) + state.log[k][id]);
    }
  }

  // Cumplimiento del año, mes a mes y días perfectos
  const rate = start <= to ? rateBetween(start, to, habits) : null;
  const months = MONTHS.map((_, m) => {
    const ms = new Date(y, m, 1), me = new Date(y, m + 1, 0);
    if (ms > t) return undefined;                          // todavía no llegó
    const a = ms < start ? start : ms, b = me > to ? to : me;
    return a > b ? null : rateBetween(a, b, habits);
  });
  let perfect = 0;
  for (let d = new Date(start); d <= to; d = addDays(d, 1)) { const r = dayRate(d); if (r != null && r >= 1) perfect++; }
  if (!done && rate == null) return null;

  // Mejor racha del año, hábito más constante y plata ahorrada
  let best = null, top = null, saved = 0, saver = null;
  for (const h of habits) {
    const ps = periods(h).filter(p => inYear(keyOf(p.date)));
    if (h.freq !== 'weekly') {
      const n = streakOf(ps).best;
      if (n >= 2 && (!best || n > best.n)) best = { h, n };
    }
    const closed = ps.filter(p => !p.pending);
    if (closed.length >= (h.freq === 'weekly' ? 4 : 14)) {
      const r = closed.filter(p => p.ok).length / closed.length;
      if (!top || r > top.rate) top = { h, rate: r };
    }
    if (isQuit(h) && h.saving > 0) {
      const money = ps.filter(p => p.ok).length * h.saving;
      saved += money;
      if (money > 0 && (!saver || money > saver.money)) saver = { h, money };
    }
  }

  // Ánimo, notas y logros
  const moods = [];
  let notes = 0;
  for (const [k, e] of Object.entries(state.days)) {
    if (!inYear(k)) continue;
    if (e.mood) moods.push(e.mood);
    if (e.note) notes++;
  }
  const achievements = Object.values(state.achievements).filter(inYear).length;
  const valid = months.map((r, m) => ({ m, rate: r })).filter(x => x.rate != null);
  const totals = [...sums].filter(([, v]) => v > 0)
    .sort((a, b) => state.habits.indexOf(a[0]) - state.habits.indexOf(b[0])).slice(0, 3)
    .map(([h, v]) => ({ h, text: amountText(h, v) }));

  return {
    year: y, start, to, partial: to < last, habits: habits.length,
    done, activeDays: activeDays.size, rate, perfect, months,
    bestMonth: valid.length >= 2 ? valid.reduce((a, b) => b.rate > a.rate ? b : a) : null,
    best, top, saved, saver, totals, achievements, notes,
    mood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null, moodDays: moods.length,
  };
}

/* ---------------------------- Ideas automáticas ---------------------------- */
function insights() {
  const out = [], t = today(), habits = activeHabits();
  if (!habits.length) return out;
  const name = h => `<b>${esc(h.emoji ? h.emoji + ' ' + h.name : h.name)}</b>`;

  // 1) Esta semana contra la anterior
  const last7 = rateBetween(addDays(t, -6), t), prev7 = rateBetween(addDays(t, -13), addDays(t, -7));
  if (last7 != null && prev7 != null) {
    const diff = Math.round((last7 - prev7) * 100);
    if (diff >= 5) out.push({ icon: '📈', html: `Los últimos 7 días cumpliste el <b>${pct(last7)}</b>: ${diff} puntos más que la semana anterior. ¡Vas mejorando!` });
    else if (diff <= -5) out.push({ icon: '📉', html: `Los últimos 7 días cumpliste el <b>${pct(last7)}</b>, ${-diff} puntos menos que la semana anterior. Una semana floja no define nada: retomá con un hábito a la vez.` });
    else out.push({ icon: '➡️', html: `Vas parejo: cumpliste el <b>${pct(last7)}</b> los últimos 7 días, igual que la semana anterior.` });
  } else if (last7 != null) {
    out.push({ icon: '📊', html: `Los últimos 7 días cumpliste el <b>${pct(last7)}</b> de tus hábitos.` });
  }

  // 2) Récords y rachas
  const stats = habits.map(h => ({ h, s: habitStats(h) }));
  const onRecord = stats.filter(x => x.s.current >= 3 && x.s.current === x.s.best).sort((a, b) => b.s.current - a.s.current)[0];
  if (onRecord) out.push({ icon: '🔥', html: `¡Estás en tu mejor racha en ${name(onRecord.h)}: ${onRecord.s.current} ${plural(onRecord.s.current, onRecord.s.weekly)}!` });
  const near = stats.filter(x => x.s.current >= 2 && x.s.best > x.s.current && x.s.best - x.s.current <= 3).sort((a, b) => (a.s.best - a.s.current) - (b.s.best - b.s.current))[0];
  if (near) {
    const left = near.s.best - near.s.current;
    out.push({ icon: '🏁', html: `Te ${left === 1 ? 'falta' : 'faltan'} ${left} ${plural(left, near.s.weekly)} para igualar tu récord en ${name(near.h)} (${near.s.best}).` });
  }

  // Plata ahorrada con hábitos para dejar
  const saver = stats.filter(x => savedMoney(x.h, x.s) > 0).sort((a, b) => savedMoney(b.h, b.s) - savedMoney(a.h, a.s))[0];
  if (saver) out.push({ icon: '💰', html: `Gracias a ${name(saver.h)} ya ahorraste <b>${fmtMoney(savedMoney(saver.h, saver.s))}</b> (${saver.s.total} ${plural(saver.s.total)} sin recaer).` });

  // 3) Mejor y peor día de la semana
  const wd = weekdayRates(habits.filter(h => h.freq !== 'weekly'), 56);
  const valid = WEEK_ORDER.filter(d => wd[d] != null);
  if (valid.length >= 5 && daysBetween(earliestStart(), t) >= 13) {
    const best = valid.reduce((a, b) => wd[b] > wd[a] ? b : a), worst = valid.reduce((a, b) => wd[b] < wd[a] ? b : a);
    if (wd[best] - wd[worst] >= 0.15) {
      out.push({ icon: '🗓️', html: `Tu mejor día es el <b>${DAY_NAMES[best]}</b> (${pct(wd[best])}) y el que más te cuesta es el <b>${DAY_NAMES[worst]}</b> (${pct(wd[worst])}).` });
    }
  }

  // 4) Ánimo
  const corr = moodCorrelations()[0];
  if (corr && corr.diff >= 0.5) {
    out.push({ icon: '😊', html: `Los días que cumplís ${name(corr.habit)}, tu ánimo suele ser <b>${fmtNum(Math.round(corr.diff * 10) / 10)} puntos más alto</b>.` });
  }

  // 5) Algo que viene costando
  const hard = stats.filter(x => x.s.rate != null && x.s.rate < 0.4 && x.s.periods >= 7).sort((a, b) => a.s.rate - b.s.rate)[0];
  if (hard) out.push({ icon: '💡', html: `${name(hard.h)} viene costando (${pct(hard.s.rate)} en ${hard.s.weekly ? '8 semanas' : '30 días'}). Probá con una meta más chica o en otro momento del día.` });

  // 6) Días perfectos del mes
  let perfect = 0;
  for (let i = 0; i < 30; i++) { const r = dayRate(addDays(t, -i)); if (r != null && r >= 1) perfect++; }
  if (perfect >= 1) out.push({ icon: '⭐', html: `Tuviste <b>${perfect} ${perfect === 1 ? 'día perfecto' : 'días perfectos'}</b> en los últimos 30 días.` });

  return out.slice(0, 5);
}

/** Un aviso para la pantalla Hoy (solo para el día de hoy) */
function todayBanner() {
  const t = today(), k = keyOf(t);
  const p = pauseOn(k);
  if (p) {
    return { icon: '🏖️', tone: 'good', html: `Estás de vacaciones${p.to === k ? ' (hoy es el último día)' : ` hasta el <b>${shortDate(parseKey(p.to))}</b>`}: tus rachas están a salvo y no te llegan avisos. Si hacés algún hábito, suma igual. <button class="link-btn" data-action="pause-end" data-from="${p.from}">Terminar la pausa</button>` };
  }
  const r = dayRate(t);
  if (r != null && r >= 1) return { icon: '🎉', html: '¡Día perfecto! Completaste todos tus hábitos de hoy.', tone: 'good' };
  const atRisk = activeHabits()
    .filter(h => !isQuit(h) && h.freq !== 'weekly' && isTracked(h, t) && !isDone(h, k))
    .map(h => ({ h, s: habitStats(h) }))
    .filter(x => x.s.current >= 3)
    .sort((a, b) => b.s.current - a.s.current)[0];
  if (atRisk) {
    return { icon: '🔥', html: `Tu racha de <b>${atRisk.s.current} días</b> en <b>${esc(atRisk.h.name)}</b> sigue viva: marcalo hoy para no perderla.`, tone: 'warn' };
  }
  return null;
}

/* ---------------------------- Logros ---------------------------- */
function achievementContext() {
  const habits = activeHabits();
  const daily = habits.filter(h => h.freq !== 'weekly');
  const p = perfectDays();
  let total = 0, bestStreak = 0;
  for (const h of habits) {
    const s = habitStats(h);
    total += s.total;
    if (h.freq !== 'weekly') bestStreak = Math.max(bestStreak, s.best);
  }
  return {
    habits: habits.length, total, bestStreak, perfectDays: p.count, bestPerfect: p.best,
    moodDays: Object.values(state.days).filter(e => e.mood).length, daily: daily.length,
  };
}

/** Desbloquea los logros alcanzados. Devuelve los nuevos. */
function checkAchievements() {
  const c = achievementContext(), fresh = [], k = keyOf(today());
  for (const a of ACHIEVEMENTS) {
    if (!state.achievements[a.id] && c[a.metric] >= a.target) { state.achievements[a.id] = k; fresh.push(a); }
  }
  return fresh;
}

/* ---------------------------- Recordatorios ---------------------------- */
const REMINDER_WINDOW = 60; // minutos después de la hora en los que todavía se avisa

function dueReminders(now, notified) {
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const k = keyOf(day), mins = now.getHours() * 60 + now.getMinutes(), out = [];
  if (pauseOn(k)) return out;                            // de vacaciones no hay avisos
  for (const h of activeHabits()) {
    if (!h.reminder || isQuit(h)) continue;
    const at = minutesOf(h.reminder);
    if (mins < at || mins > at + REMINDER_WINDOW) continue;
    if (k < h.createdAt || !isScheduled(h, day) || isOff(h, k) || isDone(h, k)) continue;
    if (h.freq === 'weekly' && weekCount(h, weekStart(day)) >= h.times) continue;
    const id = `${k}|${h.id}`;
    if (!notified.has(id)) out.push({ id, habit: h });
  }
  return out;
}

function summaryReminder(now, notified) {
  const t = state.settings.summaryTime;
  if (!t) return null;
  const day = new Date(now); day.setHours(0, 0, 0, 0);
  const k = keyOf(day), mins = now.getHours() * 60 + now.getMinutes(), at = minutesOf(t);
  const id = `${k}|resumen`;
  if (mins < at || mins > at + REMINDER_WINDOW || notified.has(id)) return null;
  const pending = activeHabits().filter(h => !isQuit(h) && h.freq !== 'weekly' && isTracked(h, day) && !isDone(h, k));
  return pending.length ? { id, pending, text: summaryText(pending) } : null;
}

/** Texto del aviso de resumen: primero los hábitos con una racha en juego. */
function summaryText(pending) {
  const list = pending.map(h => ({ h, s: currentStreak(h) })).sort((a, b) => b.s - a.s);
  const names = list.slice(0, 4).map(({ h, s }) => s >= 3 ? `${h.name} (🔥 ${s} días en juego)` : h.name).join(', ')
    + (list.length > 4 ? '…' : '');
  return `Te ${list.length === 1 ? 'falta 1 hábito' : `faltan ${list.length} hábitos`}: ${names}.`;
}

/* ---------------------------- Actualizaciones ----------------------------
   Las versiones nuevas se publican en el repositorio público BenjaGenco/Dailio (con programa/publicar.ps1).
   Ahí está «actualizacion.json»: el número de versión, las novedades y la huella (sha256) de cada archivo,
   para revisar que todo llegue entero antes de instalar nada. */
const APP_ID = 'benjamin.dailio';
const UPDATE_URL = 'https://raw.githubusercontent.com/BenjaGenco/Dailio/main/actualizacion.json';
const UPDATE_REQUIRED = ['index.html', 'styles.css', 'js/boot.js', 'js/core.js', 'js/app.js'];
const isVersion = v => /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(v));

/** Compara versiones como "1.2.10": más de 0 si a es más nueva que b, menos de 0 si es más vieja, 0 si son iguales. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

/** Lee un valor de lo que muestra «reg query» (líneas como «    DisplayVersion    REG_SZ    1.1.0»). */
function regValue(out, name) {
  const m = String(out || '').match(new RegExp(`^[ \\t]*${name}[ \\t]+REG_\\w+[ \\t]+(.*?)[ \\t]*$`, 'm'));
  return m ? m[1] : '';
}

/** ¿Es la misma carpeta? Windows no distingue mayúsculas, y da igual «/» o «\» o una barra al final. */
function samePath(a, b) {
  const n = p => String(p || '').trim().replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  return n(a) !== '' && n(a) === n(b);
}

/** Revisa el archivo de actualización. Devuelve una copia limpia, o null si algo no cierra
 *  (otra app, rutas raras como "../", huellas inválidas o faltan archivos esenciales). */
function cleanUpdateManifest(m) {
  if (!m || typeof m !== 'object' || m.app !== APP_ID || !isVersion(m.version)) return null;
  const base = `versiones/${m.version}/`;
  if (m.base !== base || !Array.isArray(m.archivos) || !m.archivos.length || m.archivos.length > 80) return null;
  const files = [], seen = new Set();
  for (const f of m.archivos) {
    const ruta = String(f && f.ruta || '');
    if (!/^(?:js\/)?[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\.(?:html|css|js|json|png|ico)$/i.test(ruta) || seen.has(ruta)) return null;
    if (!Number.isInteger(f.bytes) || f.bytes < 1 || f.bytes > 5e6 || !/^[0-9a-f]{64}$/.test(String(f.sha256))) return null;
    seen.add(ruta);
    files.push({ ruta, bytes: f.bytes, sha256: f.sha256 });
  }
  if (!UPDATE_REQUIRED.every(r => seen.has(r))) return null;
  const notes = (Array.isArray(m.novedades) ? m.novedades : [])
    .filter(n => typeof n === 'string' && n.trim()).slice(0, 12).map(n => n.trim().slice(0, 300));
  return { version: m.version, date: isKey(m.fecha) ? m.fecha : '', base, notes, files };
}

/* ---------------------------- Exportar a CSV (Excel) ---------------------------- */
function toCSV() {
  const rows = [['fecha', 'habito', 'tipo', 'valor', 'cumplido', 'saltado']];
  const keys = new Set([...Object.keys(state.log), ...Object.keys(state.skips)]);
  for (const k of [...keys].sort()) {
    for (const h of state.habits) {
      const v = getVal(h, k), sk = isOff(h, k);
      if (!v && !sk) continue;
      const tipo = isQuit(h) ? (h.type === 'count' ? 'evitar (máximo)' : 'evitar') : (h.type === 'count' ? 'cantidad' : 'sí/no');
      rows.push([k, h.name, tipo, String(v).replace('.', ','), isDone(h, k) ? 'sí' : 'no', sk ? 'sí' : 'no']);
    }
  }
  for (const [k, e] of Object.entries(state.days).sort()) {
    if (e.mood) rows.push([k, '(ánimo del día)', 'ánimo', String(e.mood), '', '']);
  }
  const cell = x => /[";\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  return '﻿' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
