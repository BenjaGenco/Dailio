'use strict';
/* =========================================================================
   Dailio · aplicación
   Eventos, formularios, menús, recordatorios, festejos y la integración
   con Windows cuando corre como programa (bandeja, inicio con Windows,
   una sola ventana abierta y copias automáticas).
   ========================================================================= */

const runtime = {
  profile: '',                 // perfil de prueba (--perfil=x): usa otra carpeta de datos
  dataDir: '', dataFile: '', backupDir: '',
  exeName: 'Dailio.exe', exePath: '',
  trayReady: false,
  backups: [],                 // [{ name, date }] más nuevas primero
  notified: new Set(),         // recordatorios ya avisados ("fecha|id")
  // Actualizaciones: idle · checking · available · none · error · installing
  update: { state: 'idle', manifest: null, checkedAt: 0, notified: '', promptOnShow: false, skip: '', waiting: 0 },
};

const ARGS = IS_APP ? (window.NL_ARGS || []) : [];
const argVal = name => { const a = ARGS.find(x => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : null; };
const hasArg = name => ARGS.includes(`--${name}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------------------- Avisos en pantalla ---------------------------- */
let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn" type="button">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('.toast-btn').onclick = () => { t.classList.remove('show'); action.run(); };
  t.classList.toggle('has-action', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6500 : 2600);
}

/** Pregunta Sí/No: cuadro nativo de Windows en el programa, confirm() en el navegador. */
async function ask(msg) {
  if (IS_APP) return (await Neutralino.os.showMessageBox('Dailio', msg, 'YES_NO', 'QUESTION')) === 'YES';
  return confirm(msg);
}

function confetti() {
  if (!state.settings.celebrations || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const ctx = c.getContext('2d'), dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  const colors = [state.settings.accent, ...COLORS];
  const parts = Array.from({ length: 150 }, () => ({
    x: W / 2 + (Math.random() - .5) * W * .35, y: H * .3,
    vx: (Math.random() - .5) * 15, vy: -Math.random() * 13 - 5,
    r: Math.random() * 7 + 4, c: colors[Math.random() * colors.length | 0],
    a: Math.random() * Math.PI, va: (Math.random() - .5) * .3,
  }));
  const t0 = performance.now(), life = 2400;
  (function frame(t) {
    const el = t - t0;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += .32; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.globalAlpha = Math.max(0, 1 - el / life);
      ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (el < life) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

/* ---------------------------- Guardado ---------------------------- */
let writeQueue = Promise.resolve();
let saveTimer = null;

async function writeFileSafe(path, txt) {
  // Escribe primero un archivo temporal y después lo reemplaza: si algo corta la escritura,
  // el archivo de datos anterior queda intacto.
  const fs = Neutralino.filesystem, tmp = path + '.tmp';
  await fs.writeFile(tmp, txt);
  try { await fs.move(tmp, path); }
  catch { await fs.writeFile(path, txt); fs.remove(tmp).catch(() => {}); }
}

function save() {
  clearTimeout(saveTimer); saveTimer = null;
  resetStatsCache();   // todo cambio pasa por acá: las estadísticas guardadas se vuelven a calcular
  if (IS_APP) {
    if (runtime.readOnly || !runtime.dataFile) { toast('⚠️ No se guardan cambios: no se pudo leer el archivo de datos al abrir.'); return writeQueue; }
    const txt = JSON.stringify(state);
    writeQueue = writeQueue
      .then(() => writeFileSafe(runtime.dataFile, txt))
      .catch(e => { console.error(e); toast('⚠️ No se pudo guardar el archivo de datos.'); });
    refreshTray();
    return writeQueue;
  }
  const txt = JSON.stringify(state);
  try { localStorage.setItem(STORAGE_KEY, txt); }
  catch (e) {
    // Si el navegador se quedó sin lugar, primero liberamos las copias automáticas: los datos de hoy valen más.
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('dailio.respaldo.') || k === 'dailio.antes-de-restaurar') localStorage.removeItem(k);
      localStorage.setItem(STORAGE_KEY, txt);
      runtime.backups = [];
    } catch { toast('⚠️ No se pudo guardar. Exportá una copia en Ajustes.'); }
  }
  return Promise.resolve();
}

const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); };
/** Termina de guardar lo pendiente (como mucho espera 4 segundos, para no trabar el cierre). */
async function flushSave() { if (saveTimer) save(); await Promise.race([writeQueue, sleep(4000)]); }

function loadBrowser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw)) : defaultState();
  } catch (e) {
    console.warn('No se pudieron leer los datos guardados', e);
    return defaultState();
  }
}

async function exists(path) {
  try { await Neutralino.filesystem.getStats(path); return true; } catch { return false; }
}

async function ensureDir(path) {
  if (!await exists(path)) await Neutralino.filesystem.createDirectory(path);
}

/** Registro de diagnóstico: solo en perfiles de prueba (--perfil=x), en la carpeta de datos de ese perfil. */
async function dlog(...parts) {
  if (!IS_APP || !runtime.profile || !runtime.dataDir) return;
  const line = `${new Date().toISOString()} ${parts.map(p => typeof p === 'string' ? p : JSON.stringify(p)).join(' ')}\n`;
  try { await Neutralino.filesystem.appendFile(runtime.dataDir + '/prueba.log', line); } catch { /* sin registro */ }
}

async function initPaths() {
  runtime.profile = (argVal('perfil') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 20);
  const arg0 = String(ARGS[0] || '').replace(/"/g, '');
  runtime.exeName = arg0.split(/[\\/]/).pop() || 'Dailio.exe';
  // Ruta completa del .exe (para "Iniciar con Windows"). Se prefiere la del propio comando si es absoluta.
  runtime.exePath = /^[a-z]:[\\/]/i.test(arg0) ? arg0.replace(/\//g, '\\')
    : String(window.NL_PATH || '').replace(/\//g, '\\').replace(/\\+$/, '') + '\\' + runtime.exeName;
  const appData = (await Neutralino.os.getPath('data')).replace(/[\\/]+$/, '');
  runtime.appData = appData;
  runtime.dataDir = `${appData}/${runtime.profile ? 'Dailio-' + runtime.profile : 'Dailio'}`;
  runtime.dataFile = runtime.dataDir + '/datos.json';
  runtime.backupDir = runtime.dataDir + '/respaldos';
  await ensureDir(runtime.dataDir);
}

/** Modo programa: lee el archivo de datos. Si está dañado, lo aparta (no lo pisa) y empieza de cero. */
async function loadApp() {
  const fs = Neutralino.filesystem;
  let txt = null;
  if (await exists(runtime.dataFile)) {
    // El archivo existe: lo intentamos leer varias veces (un antivirus puede bloquearlo un instante)
    for (let i = 0; i < 4 && txt == null; i++) {
      try { txt = await fs.readFile(runtime.dataFile); } catch { await sleep(500); }
    }
    if (txt == null) {
      // Nunca pisar un archivo que existe pero no se pudo leer
      runtime.readOnly = true;
      await Neutralino.os.showMessageBox('Dailio',
        'No se pudo leer tu archivo de datos (puede estar bloqueado por otro programa).\n\nCerrá Dailio y volvé a abrirlo en un rato. Mientras tanto no se guarda nada, para no perder tus datos.', 'OK', 'ERROR');
      return defaultState();
    }
  } else {
    // Escritura cortada justo antes de reemplazar el archivo
    try { txt = await fs.readFile(runtime.dataFile + '.tmp'); JSON.parse(txt); } catch { txt = null; }
    // Datos de cuando la app se llamaba "Mis Hábitos"
    if (!txt && !runtime.profile) { try { txt = await fs.readFile(runtime.appData + '/Mis Habitos/datos.json'); } catch { txt = null; } }
    if (!txt) return defaultState();
    await writeFileSafe(runtime.dataFile, txt);
  }
  try {
    return normalize(JSON.parse(txt));
  } catch (e) {
    const broken = `${runtime.dataDir}/datos.danado-${Date.now()}.json`;
    await fs.move(runtime.dataFile, broken).catch(() => {});
    await Neutralino.os.showMessageBox('Dailio',
      `El archivo de datos estaba dañado y se apartó como:\n${broken}\n\nPodés recuperar tus datos desde Ajustes → Copias automáticas.`, 'OK', 'WARNING');
    return defaultState();
  }
}

/* ---------------------------- Copias automáticas ---------------------------- */
async function dailyBackup() {
  const k = keyOf(today());
  try {
    if (IS_APP) {
      const fs = Neutralino.filesystem;
      await ensureDir(runtime.backupDir);
      const path = `${runtime.backupDir}/${k}.json`;
      let exists = true;
      try { await fs.getStats(path); } catch { exists = false; }
      if (!exists && state.habits.length) await fs.writeFile(path, JSON.stringify(state));
      const names = (await fs.readDirectory(runtime.backupDir))
        .filter(e => e.type === 'FILE' && /^\d{4}-\d{2}-\d{2}\.json$/.test(e.entry)).map(e => e.entry).sort();
      for (const old of names.slice(0, Math.max(0, names.length - 14))) await fs.remove(`${runtime.backupDir}/${old}`).catch(() => {});
      runtime.backups = names.slice(-14).reverse().map(n => ({ name: n, date: n.slice(0, 10) }));
      await folderBackup();
    } else {
      const key = `dailio.respaldo.${k}`;
      if (!localStorage.getItem(key) && state.habits.length) localStorage.setItem(key, JSON.stringify(state));
      const keys = Object.keys(localStorage).filter(x => /^dailio\.respaldo\.\d{4}-\d{2}-\d{2}$/.test(x)).sort();
      for (const old of keys.slice(0, Math.max(0, keys.length - 7))) localStorage.removeItem(old);
      runtime.backups = keys.slice(-7).reverse().map(x => ({ name: x, date: x.slice(-10) }));
    }
  } catch (e) { console.warn('No se pudo hacer la copia automática', e); }
}

/** Copia extra en una carpeta elegida por el usuario (por ejemplo, de OneDrive). Solo archivos "dailio-auto-*". */
async function folderBackup(force = false) {
  const dir = state.settings.backupFolder;
  if (!IS_APP || !dir || runtime.readOnly || !state.habits.length) return false;
  const fs = Neutralino.filesystem, path = `${dir}/dailio-auto-${keyOf(today())}.json`;
  try {
    if (force || !await exists(path)) await fs.writeFile(path, JSON.stringify(state));
    const names = (await fs.readDirectory(dir))
      .filter(e => e.type === 'FILE' && /^dailio-auto-\d{4}-\d{2}-\d{2}\.json$/.test(e.entry)).map(e => e.entry).sort();
    for (const old of names.slice(0, Math.max(0, names.length - 14))) await fs.remove(`${dir}/${old}`).catch(() => {});
    return true;
  } catch (e) {
    dlog('copia en carpeta falló', String(e && e.message || e));
    return false;
  }
}

async function chooseBackupFolder() {
  let start = '';
  try { start = await Neutralino.os.getEnv('OneDrive'); } catch { /* sin OneDrive */ }
  if (!start) start = await Neutralino.os.getPath('documents').catch(() => '');
  const dir = await Neutralino.os.showFolderDialog('Elegí dónde guardar las copias de Dailio', start ? { defaultPath: start } : {});
  if (!dir) return;
  state.settings.backupFolder = String(dir).replace(/[\\/]+$/, '');
  save();
  if (await folderBackup(true)) toast('Listo: tus copias también se guardan en esa carpeta');
  else toast('⚠️ No se pudo guardar en esa carpeta. Probá con otra.');
  render();
}

async function readBackup(name) {
  if (IS_APP) {
    if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(name)) throw new Error('Nombre inválido');
    return Neutralino.filesystem.readFile(`${runtime.backupDir}/${name}`);
  }
  if (!/^dailio\.respaldo\.\d{4}-\d{2}-\d{2}$/.test(name)) throw new Error('Nombre inválido');
  return localStorage.getItem(name);
}

async function restoreBackup(name) {
  let data;
  try { data = normalize(JSON.parse(await readBackup(name))); }
  catch { toast('⚠️ No se pudo leer esa copia'); return; }
  const label = dateLabel(parseKey(name.match(/\d{4}-\d{2}-\d{2}/)[0]));
  if (!await ask(`¿Volver a tus datos del ${label}? (${data.habits.length} hábitos)\n\nLo que hiciste después de ese día se pierde. Antes de restaurar, se guarda una copia de cómo están ahora.`)) return;
  const current = JSON.stringify(state);
  if (IS_APP) await Neutralino.filesystem.writeFile(`${runtime.dataDir}/antes-de-restaurar-${Date.now()}.json`, current).catch(() => {});
  else { try { localStorage.setItem('dailio.antes-de-restaurar', current); } catch {} }
  data.meta.achievementsInit = true;
  data.meta.lastSeenVersion = APP_VERSION;
  state = data;
  checkAchievements();
  save(); applyTheme(); render();
  toast('Datos restaurados');
}

/* ---------------------------- Apariencia ---------------------------- */
const media = matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const s = state.settings;
  const mode = s.mode === 'system' ? (media.matches ? 'dark' : 'light') : s.mode;
  const pal = (THEMES[s.theme] || THEMES.clasico)[mode];
  const root = document.documentElement;
  root.dataset.mode = mode;
  for (const [k, v] of Object.entries(pal)) root.style.setProperty('--' + k, v);
  root.style.setProperty('--accent', s.accent);
  root.style.setProperty('--on-accent', luminance(s.accent) > 0.45 ? '#111111' : '#ffffff');
  for (const el of [$('#app'), $('.topbar')]) if (el) el.style.zoom = s.zoom === 1 ? '' : String(s.zoom);
}
media.addEventListener?.('change', () => { if (state.settings.mode === 'system') { applyTheme(); render(); } });

/* ---------------------------- Cambios y festejos ---------------------------- */
let wasPerfectToday = false;

/** Guarda, revisa logros y festeja si corresponde. Llamar después de cada cambio del usuario.
 *  Devuelve true si mostró algún festejo (día perfecto o logro). */
function commit({ rerender = true } = {}) {
  resetStatsCache();   // algo cambió: las estadísticas se recalculan una vez y se reusan en toda la pantalla
  const won = checkChallenges();
  const fresh = checkAchievements();
  save();
  if (rerender) render();
  const r = dayRate(today());
  const perfect = r != null && r >= 1;
  let celebrated = false;
  if (perfect && !wasPerfectToday) {
    if (runtime.hidden) { notify('🎉 ¡Día perfecto!', 'Completaste todos tus hábitos de hoy.'); celebrated = true; }
    else if (ui.date === keyOf(today()) && ui.view === 'hoy') {
      confetti();
      playSound('perfect');
      toast('🎉 ¡Día perfecto! Completaste todos tus hábitos.');
      celebrated = true;
    }
  }
  wasPerfectToday = perfect;
  if (won.length) { celebrateChallenge(won[0], celebrated); celebrated = true; }
  if (fresh.length) { celebrateAchievements(fresh); celebrated = true; }
  return celebrated;
}

/** Festejo al completar un reto (si ya hubo otro festejo, espera un poco para no taparlo) */
function celebrateChallenge(h, after = false) {
  const name = `${h.emoji ? h.emoji + ' ' : ''}${h.name}`;
  const msg = `🏅 ¡Completaste el reto de ${h.challenge} días con ${name}!`;
  if (runtime.hidden) { notify('🏅 ¡Reto cumplido!', `${h.challenge} días con ${name}. ¿Vamos por otro?`); return; }
  setTimeout(() => { confetti(); playSound('logro'); toast(msg); }, after ? 2600 : 300);
}

function celebrateAchievements(list) {
  const a = list[list.length - 1];
  const more = list.length > 1 ? ` (y ${list.length - 1} más)` : '';
  if (runtime.hidden) { notify('🏆 Logro desbloqueado', `${a.icon} ${a.name}${more}: ${a.desc}`); return; }
  setTimeout(() => {
    confetti();
    playSound('logro');
    toast(`🏆 Logro desbloqueado: ${a.icon} ${a.name}${more}`,
      { label: 'Ver', run: () => { ui.view = 'stats'; ui.scope = 'all'; render(); setTimeout(() => $('.badges')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); } });
  }, 700);
}

/** Cambia lo registrado de un hábito y festeja si corresponde: un sonido al cumplirlo y un aviso al llegar a una racha redonda. */
function changeValue(h, k, value) {
  const track = !isQuit(h) && k === keyOf(today());
  const wasDone = isDone(h, k), before = track ? currentStreak(h) : 0;
  setVal(h, k, value);
  const celebrated = commit();
  if (!track || wasDone || !isDone(h, k)) return;
  if (!celebrated) playSound('done');
  const weekly = h.freq === 'weekly', m = streakMilestone(before, currentStreak(h), weekly);
  if (!m) return;
  const name = `${h.emoji ? h.emoji + ' ' : ''}${h.name}`;
  const msg = `🔥 ¡${m} ${weekly ? 'semanas seguidas' : 'días seguidos'} con ${name}!`;
  if (runtime.hidden) notify(msg, 'Seguí así: cada día suma.');
  else setTimeout(() => toast(msg), celebrated ? 3300 : 0);
}

/* ---------------------------- Sonidos (hechos con el navegador, sin archivos) ---------------------------- */
let audioCtx = null, audioIdle = null;
function audioContext() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  return audioCtx;
}
/** Crear el audio la primera vez tarda (hasta ~0,3 s): se prepara apenas abre Dailio, así el primer clic no se traba. */
function warmUpAudio() {
  if (!state.settings.sounds || audioCtx) return;
  audioContext()?.suspend?.().catch(() => {});
}
function playSound(kind = 'done') {
  if (!state.settings.sounds || runtime.hidden) return;
  try {
    if (!audioContext()) return;
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
    clearTimeout(audioIdle);   // después de sonar se suspende: el audio no queda prendido gastando batería
    audioIdle = setTimeout(() => audioCtx.suspend().catch(() => {}), 4000);
    const notes = { done: [880, 1318.5], perfect: [523.25, 659.25, 783.99, 1046.5], logro: [659.25, 830.61, 987.77, 1318.5] }[kind] || [880];
    const gap = kind === 'done' ? 0.07 : 0.11, t0 = audioCtx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = t0 + i * gap;
      const len = i === notes.length - 1 ? 0.5 : 0.22;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + len + 0.05);
    });
  } catch { /* sin sonido */ }
}

/* ---------------------------- Notificaciones ---------------------------- */
async function notify(title, body) {
  if (IS_APP) {
    try { await Neutralino.os.showNotification(title, body, 'INFO'); } catch (e) { console.warn(e); }
    return;
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, icon: 'icono.png' }); } catch (e) { console.warn(e); }
  }
}

function checkReminders() {
  if (!state.settings.notifications) return;
  const now = new Date(), k = keyOf(now);
  for (const r of dueReminders(now, runtime.notified)) {
    runtime.notified.add(r.id);
    const h = r.habit;
    const left = h.type === 'count' ? Math.max(0, h.target - getVal(h, k)) : 0;
    notify(`${h.emoji ? h.emoji + ' ' : ''}${h.name}`,
      (h.type === 'count' ? `Te faltan ${fmtNum(left)} ${h.unit} para tu meta de hoy.` : 'Es hora de tu hábito. ¡Vos podés!')
      + (h.why ? ` Acordate: ${h.why}` : ''));
  }
  const s = summaryReminder(now, runtime.notified);
  if (s) {
    runtime.notified.add(s.id);
    notify('Dailio · resumen del día', s.text);
  }
}

/* ---------------------------- Integración con Windows ---------------------------- */
async function showWindow() {
  try {
    await Neutralino.window.show();
    await Neutralino.window.unminimize().catch(() => {});
    await Neutralino.window.focus();
  } catch (e) { console.warn(e); }
  runtime.hidden = false;
  dlog('mostrar ventana');
  if (runtime.update.promptOnShow) setTimeout(() => offerUpdate(), 800);
  render();
}

/* ---------------------------- Actualizaciones ----------------------------
   Al abrir Dailio (y cada 6 horas si queda abierto) se fija en GitHub si hay una versión nueva y pregunta.
   Al aceptar: baja todos los archivos y revisa sus huellas, guarda la versión actual en «resources.anterior»,
   instala y recarga. Si algo falla en el medio, vuelve solo a la versión anterior. */
const UPDATE_EVERY = 6 * 3600_000;
const appRoot = () => String(window.NL_PATH || '').replace(/[\\/]+$/, '');
// Para probar sin GitHub (solo en un perfil de prueba): --actualizar-desde=http://localhost:8766/actualizacion.json
const updateUrl = () => (runtime.profile && argVal('actualizar-desde')) || UPDATE_URL;
// En los perfiles de prueba solo se busca si se pide (--actualizar-desde o --buscar-actualizacion)
const updatesOn = () => IS_APP && !!appRoot() && (!runtime.profile || !!argVal('actualizar-desde') || hasArg('buscar-actualizacion'));

async function fetchTimeout(url, ms, read) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await read(r);
  } finally { clearTimeout(t); }
}

async function sha256Hex(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h, b => b.toString(16).padStart(2, '0')).join('');
}

/** Redibuja Ajustes si está a la vista, sin interrumpir a quien está escribiendo ahí. */
function refreshSettingsView() {
  if (ui.view === 'ajustes' && !document.activeElement?.matches?.('#app input, #app select, #app textarea')) render();
}

function paintUpdateBadge() {
  const tab = $('.tab[data-view="ajustes"]'), on = runtime.update.state === 'available';
  if (!tab) return;
  tab.classList.toggle('has-update', on);
  tab.title = on ? 'Ajustes (A) · hay una versión nueva de Dailio' : 'Ajustes (A)';
}

/** Se fija si hay una versión nueva. manual: el botón «Buscar ahora» de Ajustes (también avisa si no hay). */
async function checkForUpdate({ manual = false } = {}) {
  const u = runtime.update;
  if (!updatesOn() || u.state === 'checking' || u.state === 'installing') return;
  if (!manual && (!state.settings.checkUpdates || !navigator.onLine)) return;
  u.state = 'checking';
  refreshSettingsView();
  try {
    const url = updateUrl();
    const m = cleanUpdateManifest(await fetchTimeout(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, 15000, r => r.json()));
    if (!m) throw new Error('el archivo de actualización no es válido');
    u.checkedAt = Date.now();
    const newer = compareVersions(m.version, APP_VERSION) > 0;
    u.manifest = newer ? m : null;
    u.state = newer ? 'available' : 'none';
    dlog('buscar actualización', { publicada: m.version, instalada: APP_VERSION, nueva: newer });
    if (newer) offerUpdate({ manual });
    else if (manual) toast('✅ Tenés la última versión de Dailio');
  } catch (e) {
    u.state = u.manifest ? 'available' : 'error';
    dlog('buscar actualización falló', String(e && e.message || e));
    if (manual) toast('⚠️ No se pudo buscar: revisá tu conexión a internet');
  }
  paintUpdateBadge();
  refreshSettingsView();
}

/** Ofrece la versión nueva cuando se pueda: con la ventana a la vista, grande y sin otra ventanita abierta. */
function offerUpdate({ manual = false } = {}) {
  const u = runtime.update, m = u.manifest;
  if (!m || u.state !== 'available') return;
  if (!manual && (u.skip === m.version || state.meta.updateDismissed === `${m.version}|${keyOf(today())}`)) return;
  if (runtime.profile && hasArg('actualizar-ya')) { openUpdatePrompt(); installUpdate(); return; }   // pruebas automáticas
  if (runtime.hidden) {
    // Dailio está en la bandeja: un aviso de Windows ahora y la pregunta cuando se abra la ventana
    if (state.settings.notifications && u.notified !== m.version) {
      u.notified = m.version;
      notify('🆕 Hay una versión nueva de Dailio', `La ${m.version} está lista. Abrí Dailio para actualizarlo: tarda unos segundos.`);
    }
    u.promptOnShow = true;
    return;
  }
  if (ui.mini || document.querySelector('dialog[open]')) {
    if (!u.waiting) u.waiting = setTimeout(() => { u.waiting = 0; offerUpdate({ manual }); }, 4000);
    return;
  }
  openUpdatePrompt();
}

const notesList = notes => notes.length
  ? `<p class="update-what">Qué trae:</p><ul class="update-notes">${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '';

function openUpdatePrompt() {
  const m = runtime.update.manifest;
  if (!m) return;
  runtime.update.promptOnShow = false;
  openInfo(`<h2>🆕 Hay una versión nueva de Dailio</h2>
    <p>Tenés la <b>${esc(APP_VERSION)}</b> y ya salió la <b>${esc(m.version)}</b>. Actualizar tarda unos segundos y tus datos no se tocan.</p>
    ${notesList(m.notes)}
    <p class="update-status" id="updateStatus" role="status" aria-live="polite"></p>`,
    `<button type="button" class="btn" data-action="update-later">Más tarde</button>
    <button type="button" class="btn primary" data-action="update-install">⬇️ Actualizar ahora</button>`);
}

async function installUpdate() {
  const u = runtime.update, m = u.manifest;
  if (!m || u.state === 'installing') return;
  u.state = 'installing';
  const fs = Neutralino.filesystem, root = appRoot(), res = `${root}/resources`, old = `${root}/resources.anterior`;
  const dlg = $('#infoDialog'), actions = $('#infoDialog .modal-actions');
  const status = txt => { const el = $('#updateStatus'); if (el) el.textContent = txt; };
  dlg.classList.add('busy');
  actions.innerHTML = '<button type="button" class="btn primary" disabled>Actualizando…</button>';
  dlog('actualizando', { desde: APP_VERSION, hacia: m.version });
  let writing = false;
  try {
    // 1) Bajar todo y revisar que cada archivo llegue entero, antes de tocar nada
    const files = [];
    for (const [i, f] of m.files.entries()) {
      status(`Descargando ${i + 1} de ${m.files.length}…`);
      const buf = await fetchTimeout(new URL(m.base + f.ruta, updateUrl()).href, 30000, r => r.arrayBuffer());
      if (buf.byteLength !== f.bytes || await sha256Hex(buf) !== f.sha256) throw new Error(`${f.ruta} llegó incompleto o cambiado`);
      files.push({ ...f, buf });
    }
    // 2) Guardar la versión actual, para poder volver atrás
    status('Guardando una copia de la versión actual…');
    await fs.remove(old).catch(() => {});
    await fs.copy(res, old, { recursive: true, overwrite: true });
    await fs.copy(`${root}/neutralino.config.json`, `${root}/neutralino.config.anterior.json`, { overwrite: true }).catch(() => {});
    // 3) Instalar: cada archivo se escribe aparte y recién después reemplaza al viejo
    status('Instalando…');
    writing = true;
    for (const f of files) {
      const dest = f.ruta === 'neutralino.config.json' ? `${root}/${f.ruta}` : `${res}/${f.ruta}`;
      if (f.ruta.startsWith('js/')) await ensureDir(`${res}/js`);
      await fs.writeBinaryFile(`${dest}.nuevo`, f.buf);
      try { await fs.move(`${dest}.nuevo`, dest); }
      catch { await fs.writeBinaryFile(dest, f.buf); await fs.remove(`${dest}.nuevo`).catch(() => {}); }
    }
    // 4) Anotar la actualización (si la versión nueva no llegara a arrancar, boot.js ofrece volver) y recargar
    await fs.writeFile(`${root}/actualizando.json`, JSON.stringify({ desde: APP_VERSION, hacia: m.version, novedades: m.notes, fecha: new Date().toISOString() }));
    status('¡Listo! Abriendo la versión nueva…');
    dlog('actualizado', m.version);
    finishTimer({ silent: true });
    await flushSave();
    await sleep(700);
    location.reload();
  } catch (e) {
    dlog('actualización falló', String(e && e.message || e));
    const restored = writing ? await restorePrevious().catch(() => false) : false;
    u.state = 'available';
    dlg.classList.remove('busy');
    status(!writing ? '⚠️ No se pudo bajar la versión nueva (¿se cortó internet?). Tu Dailio sigue igual: probá de nuevo en un rato.'
      : restored ? '⚠️ No se pudo terminar de instalar, así que volví a tu versión anterior. Probá de nuevo en un rato.'
      : '⚠️ No se pudo terminar de instalar. Si Dailio anda raro, volvé a instalarlo desde github.com/BenjaGenco/Dailio.');
    actions.innerHTML = `<button type="button" class="btn" data-action="close-dialog">Cerrar</button>
      <button type="button" class="btn primary" data-action="update-install">Reintentar</button>`;
  }
}

/** Vuelve a poner la versión guardada en «resources.anterior». */
async function restorePrevious() {
  const fs = Neutralino.filesystem, root = appRoot(), old = `${root}/resources.anterior`;
  if (!await exists(old)) return false;
  await fs.copy(old, `${root}/resources`, { recursive: true, overwrite: true });
  if (await exists(`${root}/neutralino.config.anterior.json`)) {
    await fs.copy(`${root}/neutralino.config.anterior.json`, `${root}/neutralino.config.json`, { overwrite: true });
  }
  dlog('volvió a la versión anterior');
  return true;
}

/** Al arrancar: ¿venimos de instalar una actualización? (lo anota installUpdate en «actualizando.json») */
async function readUpdateMarker() {
  const fs = Neutralino.filesystem, root = appRoot();
  try { runtime.update.skip = String(await fs.readFile(`${root}/version-salteada.txt`)).trim(); } catch { /* ninguna */ }
  try {
    const info = JSON.parse(await fs.readFile(`${root}/actualizando.json`));
    return info && typeof info === 'object' ? info : null;
  } catch { return null; }
}

/** La versión nueva arrancó bien: borra la marca. Si no es la versión esperada, no la vuelve a ofrecer sola. */
async function finishUpdate(info) {
  const fs = Neutralino.filesystem, root = appRoot();
  await fs.remove(`${root}/actualizando.json`).catch(() => {});
  if (info.hacia !== APP_VERSION) {
    runtime.update.skip = String(info.hacia);
    await fs.writeFile(`${root}/version-salteada.txt`, runtime.update.skip).catch(() => {});
    dlog('la versión instalada no es la esperada', { esperada: info.hacia, arranco: APP_VERSION });
    return false;
  }
  dlog('arrancó la versión nueva', APP_VERSION);
  return true;
}

function updatedHTML(info) {
  const notes = (Array.isArray(info.novedades) ? info.novedades : []).filter(n => typeof n === 'string').slice(0, 12);
  return `<h2>✅ Dailio se actualizó a la ${esc(APP_VERSION)}</h2>
    <p>Listo, ya tenés la versión nueva. Tus hábitos y tus datos están intactos.</p>
    ${notesList(notes)}`;
}

/* ---------------------------- Modo mini: ventanita fija arriba de todo ---------------------------- */
// Tamaño en píxeles de la página: se multiplica por la escala de Windows (125 %, 150 %…) para que se vea igual en todas las pantallas.
const MINI_SIZE = { width: 390, height: 640 };
const physical = n => Math.round(n * (window.devicePixelRatio || 1));

async function enterMini() {
  if (!IS_APP || ui.mini) return;
  try {
    const max = await Neutralino.window.isMaximized();
    if (max) await Neutralino.window.unmaximize();
    const [size, pos] = await Promise.all([Neutralino.window.getSize(), Neutralino.window.getPosition()]);
    runtime.normalWindow = { size, pos, max };
    closeMenu(); document.querySelectorAll('dialog[open]').forEach(d => d.close());
    ui.mini = true; ui.view = 'hoy'; ui.date = keyOf(today());
    document.body.classList.add('mini');
    render(); window.scrollTo(0, 0);
    // Si ya la usaste en esta sesión, vuelve al lugar y tamaño donde la dejaste
    const last = runtime.miniWindow;
    const height = Math.min(MINI_SIZE.height, (screen.availHeight || 800) - 80);
    await Neutralino.window.setSize({
      width: last ? last.size.width : physical(MINI_SIZE.width), height: last ? last.size.height : physical(height),
      minWidth: physical(300), minHeight: physical(240),
    });
    if (last) await Neutralino.window.move(last.pos.x, last.pos.y);
    await Neutralino.window.setAlwaysOnTop(true);
    if (runtime.profile) dlog('modo mini', 'on', { escala: window.devicePixelRatio, ventana: await Neutralino.window.getSize(), pagina: [innerWidth, innerHeight] });
  } catch (e) {
    console.error(e); dlog('modo mini falló', String(e && e.message || e));
    toast('⚠️ No se pudo pasar al modo mini');
    await exitMini();
  }
}

async function exitMini() {
  if (!ui.mini) return;
  ui.mini = false;
  document.body.classList.remove('mini');
  render();
  try {
    try { const [size, pos] = await Promise.all([Neutralino.window.getSize(), Neutralino.window.getPosition()]); runtime.miniWindow = { size, pos }; } catch {}
    await Neutralino.window.setAlwaysOnTop(false);
    const w = runtime.normalWindow;
    if (w) {
      await Neutralino.window.setSize({ width: w.size.width, height: w.size.height, minWidth: 420, minHeight: 500 });
      await Neutralino.window.move(w.pos.x, w.pos.y);
      if (w.max) await Neutralino.window.maximize();
    }
    if (runtime.profile) dlog('modo mini', 'off', { ventana: await Neutralino.window.getSize() });
  } catch (e) { console.error(e); }
}

async function quitApp() {
  finishTimer({ silent: true });   // si había un temporizador andando, sus minutos no se pierden
  if (ui.mini) await Promise.race([exitMini(), sleep(1500)]);   // así la próxima vez abre con la ventana grande
  await flushSave();
  await Promise.race([folderBackup(true), sleep(3000)]);
  try { await Neutralino.filesystem.remove(runtime.dataDir + '/instancia.json'); } catch {}
  Neutralino.app.exit();
}

/** Menú de la bandeja: el progreso de hoy y los hábitos, para marcarlos sin abrir la ventana. */
function trayItems() {
  const t = today(), k = keyOf(t), items = [];
  const list = activeHabits().filter(h => !isQuit(h) && (h.freq === 'weekly' || isScheduled(h, t)) && k >= h.createdAt);
  if (list.length) {
    const tracked = activeHabits().filter(h => isTracked(h, t));
    const done = tracked.filter(h => isDone(h, k)).length;
    items.push({ id: 'progreso', text: tracked.length ? `Hoy: ${done} de ${tracked.length} cumplidos` : 'Hoy', isDisabled: true });
    for (const h of list.slice(0, 15)) {
      const skipped = isSkipped(h, k);
      let text = h.name;
      if (h.type === 'count') text += `  (${fmtNum(getVal(h, k))}/${fmtNum(h.target)}${h.unit ? ' ' + h.unit : ''})`;
      if (h.freq === 'weekly') text += `  (${weekCount(h, weekStart(t))}/${h.times} esta semana)`;
      if (skipped) text += '  · saltado';
      else if (isOff(h, k)) text += '  · de vacaciones';
      items.push({ id: 'h:' + h.id, text: text.replace(/&/g, '&&'), isChecked: isDone(h, k), isDisabled: skipped });
    }
    items.push({ text: '-' });
  }
  items.push({ id: 'abrir', text: 'Abrir Dailio' }, { text: '-' }, { id: 'salir', text: 'Salir de Dailio' });
  return items;
}

async function setupTray() {
  if (runtime.trayReady) return true;
  try {
    await Neutralino.os.setTray({ icon: '/resources/icono.png', menuItems: trayItems() });
    runtime.trayReady = true;
  } catch (e) { dlog('bandeja falló', String(e && e.message || e)); }
  return runtime.trayReady;
}

let trayTimer = null;
function refreshTray() {
  if (!IS_APP || !runtime.trayReady) return;
  clearTimeout(trayTimer);
  trayTimer = setTimeout(() => {
    Neutralino.os.setTray({ icon: '/resources/icono.png', menuItems: trayItems() })
      .then(() => dlog('bandeja actualizada'))
      .catch(e => dlog('bandeja: no se pudo actualizar', String(e && e.message || e)));
  }, 250);
}

function onTrayClick(id) {
  if (!id) return;
  if (id.startsWith('h:')) {
    const h = habitById(id.slice(2)), k = keyOf(today());
    if (!h || isSkipped(h, k)) return;
    changeValue(h, k, h.type === 'check' ? (getVal(h, k) >= 1 ? 0 : 1) : getVal(h, k) + h.step);
    dlog('bandeja: marcar', { habito: h.name, valor: getVal(h, k) });
    return;
  }
  if (id === 'abrir') showWindow();
  else if (id === 'salir') quitApp();
}

async function onWindowClose() {
  dlog('cerrar ventana', { bandeja: state.settings.closeToTray && runtime.trayReady });
  if (state.settings.closeToTray && runtime.trayReady) {
    await flushSave();
    await Neutralino.window.hide();
    runtime.hidden = true;
    folderBackup(true);
    if (!state.meta.trayHintShown) {
      state.meta.trayHintShown = true;
      save();
      notify('Dailio sigue abierto', 'Quedó en la bandeja del sistema, junto al reloj. Tocá su ícono para marcar hábitos o para salir del todo.');
    }
    return;
  }
  await quitApp();
}

async function processAlive(pid) {
  try {
    const r = await Neutralino.os.execCommand(`tasklist /FI "PID eq ${Number(pid)}" /FO CSV /NH`);
    const out = String(r.stdOut || '').toLowerCase();
    return out.includes(`"${Number(pid)}"`) && out.includes(runtime.exeName.toLowerCase());
  } catch { return false; }
}

/** Evita dos ventanas de Dailio a la vez (se pisarían los datos). Si ya hay una, la trae al frente. */
async function ensureSingleInstance() {
  const fs = Neutralino.filesystem;
  const lock = runtime.dataDir + '/instancia.json', flag = runtime.dataDir + '/mostrar.flag';
  const myPid = Number(window.NL_PID) || await Neutralino.app.getProcessId().catch(() => 0);
  try {
    const info = JSON.parse(await fs.readFile(lock));
    if (info && info.pid && Number(info.pid) !== myPid && await processAlive(info.pid)) {
      await fs.writeFile(flag, String(Date.now()));
      await sleep(1800);
      const consumed = !await exists(flag);
      dlog('ya había otra instancia', { pid: info.pid, respondio: consumed });
      if (!consumed) {
        await fs.remove(flag).catch(() => {});
        await Neutralino.os.showMessageBox('Dailio', 'Dailio ya está abierto. Si no ves la ventana, buscalo en la bandeja del sistema, junto al reloj.', 'OK', 'INFO');
      }
      Neutralino.app.exit();
      return false;
    }
  } catch { /* no hay otra instancia */ }
  await fs.writeFile(lock, JSON.stringify({ pid: myPid, exe: runtime.exeName, since: new Date().toISOString() }));
  await fs.remove(flag).catch(() => {});
  // Otra instancia pide que nos mostremos dejando un archivo "mostrar.flag"
  setInterval(async () => {
    try { await fs.getStats(flag); } catch { return; }
    await fs.remove(flag).catch(() => {});
    showWindow();
  }, 1000);
  return true;
}

// En un perfil de prueba se usa otra clave del registro, así las pruebas nunca tocan el inicio real de Windows.
const runKey = () => runtime.profile ? 'HKCU\\Software\\Dailio-pruebas\\Run' : 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const runValueName = () => runtime.profile ? `Dailio-${runtime.profile}` : 'Dailio';

async function setAutostart(on) {
  const extra = runtime.profile ? ` --perfil=${runtime.profile}` : '';
  const cmd = on
    ? `reg add "${runKey()}" /v "${runValueName()}" /t REG_SZ /d "\\"${runtime.exePath}\\" --oculto --window-hidden=true${extra}" /f`
    : `reg delete "${runKey()}" /v "${runValueName()}" /f`;
  try {
    const r = await Neutralino.os.execCommand(cmd);
    dlog('inicio con Windows', { on, ok: r.exitCode === 0, cmd });
    return r.exitCode === 0;
  } catch (e) { dlog('inicio con Windows falló', String(e && e.message || e)); return false; }
}

async function autostartEnabled() {
  try { return (await Neutralino.os.execCommand(`reg query "${runKey()}" /v "${runValueName()}"`)).exitCode === 0; }
  catch { return false; }
}

/** Si el inicio con Windows quedó distinto de lo elegido (por ejemplo, se movió el programa), lo corrige. */
async function syncAutostart() {
  const on = await autostartEnabled();
  if (state.settings.autostart) await setAutostart(true);   // re-escribe la ruta por si cambió
  else if (on) await setAutostart(false);
}

// «Aplicaciones instaladas» de Windows: esa entrada la crea el instalador. En un perfil de prueba se usa otra.
const uninstallKey = () => `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${runtime.profile ? 'Dailio-' + runtime.profile : 'Dailio'}`;

/** Que Windows muestre la versión que está corriendo (al actualizarse sola, la entrada quedaba con la anterior).
 *  Solo si esa entrada es de esta misma carpeta: una copia suelta (por ejemplo, el .zip sin instalar) no la toca. */
async function syncInstalledVersion() {
  try {
    const q = await Neutralino.os.execCommand(`reg query "${uninstallKey()}"`);
    if (q.exitCode !== 0) return dlog('versión en Windows: no está instalado con el instalador');
    const where = regValue(q.stdOut, 'InstallLocation'), shown = regValue(q.stdOut, 'DisplayVersion');
    if (!samePath(where, appRoot())) return dlog('versión en Windows: la entrada es de otra carpeta', where);
    if (shown === APP_VERSION) return;
    const r = await Neutralino.os.execCommand(`reg add "${uninstallKey()}" /v DisplayVersion /t REG_SZ /d "${APP_VERSION}" /f`);
    dlog('versión en Windows', { antes: shown, ahora: APP_VERSION, ok: r.exitCode === 0 });
  } catch (e) { dlog('versión en Windows falló', String(e && e.message || e)); }
}

/* ---------------------------- Formulario de hábito ---------------------------- */
const dialog = $('#habitDialog'), form = $('#habitForm');
const F = name => form.elements[name];
let editingId = null, formColor = COLORS[0], formDays = new Set();

function buildFormStatic() {
  $('#emojiPicks').innerHTML = EMOJIS.map(e => `<button type="button" data-emoji="${e}" aria-label="Usar ${e}">${e}</button>`).join('');
  $('#dayChips').innerHTML = WEEK_ORDER.map(d => `<button type="button" class="day-chip" data-day="${d}" title="${cap(DAY_NAMES[d])}" aria-label="${cap(DAY_NAMES[d])}">${DAY_SHORT[d]}</button>`).join('');
  $('#slotOptions').innerHTML = SLOTS.map(s => `<label><input type="radio" name="timeOfDay" value="${s.id}"><span>${s.icon} ${s.id === 'any' ? 'Cualquiera' : s.label}</span></label>`).join('');
  $('#templates').innerHTML = TEMPLATES.map((t, i) => `<button type="button" class="template-chip ${t.goal === 'quit' ? 'quit' : ''}" data-template="${i}">${t.emoji} ${esc(t.name)}</button>`).join('');
}

function paintForm() {
  const type = F('type').value, freq = F('freq').value, quit = F('goal').value === 'quit';
  if (quit && freq === 'weekly') F('freq').value = 'daily';
  $('#countFields').hidden = type !== 'count';
  $('#daysField').hidden = F('freq').value !== 'days';
  $('#timesField').hidden = F('freq').value !== 'weekly';
  $('#weeklyOption').hidden = quit;
  $('#reminderRow').hidden = quit;
  $('#savingField').hidden = !quit;
  $('#challengeField').hidden = F('freq').value === 'weekly';
  paintChallengeHint();
  $('#typeCheckLabel').textContent = quit ? 'Sí / No (marcás si recaés)' : 'Sí / No';
  $('#typeCountLabel').textContent = quit ? 'Con un máximo por día' : 'Cantidad';
  $('#targetLabel').textContent = quit ? 'Máximo por día' : 'Meta diaria';
  F('target').min = quit ? '0' : '0.01';
  $('#typeHint').textContent = quit
    ? (type === 'count' ? 'Cumplís el día si no pasás el máximo. Ej: máximo 2 cafés.' : 'Cada día sin recaer cuenta como cumplido. Si recaés, lo marcás.')
    : (type === 'count' ? 'Sumás de a poco durante el día hasta llegar a la meta. Ej: 8 vasos de agua.' : 'Lo marcás cuando lo hiciste. Ej: meditar.');
  $('#habitColors').innerHTML = COLORS.map(c => `<button type="button" class="swatch ${c === formColor ? 'active' : ''}" style="background:${c}" data-color="${c}" aria-label="Color ${c}"></button>`).join('');
  document.querySelectorAll('.day-chip').forEach(b => b.classList.toggle('on', formDays.has(Number(b.dataset.day))));
}

/** Texto de ayuda del reto: cuánto lleva el actual o cuál completó */
function paintChallengeHint() {
  const h = editingId ? habitById(editingId) : null, el = $('#challengeHint');
  if (!el) return;
  const p = h && h.challenge ? challengeProgress(h) : null;
  el.textContent = p && !h.challengeDone && Number(F('challenge').value) === h.challenge
    ? `Vas ${p.done} de ${p.target} días desde el ${shortDate(parseKey(h.challengeFrom))}.`
    : p && h.challengeDone ? `🏅 Ya completaste un reto de ${h.challenge} días. Elegí otro para empezar uno nuevo.`
    : 'Cumplilo esa cantidad de días (no hace falta que sean seguidos).';
}

/** Cómo queda el reto al guardar: uno nuevo arranca hoy; si ya había uno en curso, sigue desde su inicio. */
function challengeFromForm(n) {
  const prev = editingId ? habitById(editingId) : null;
  const active = prev && prev.challenge && !prev.challengeDone;
  if (!n) return active || !prev ? { challenge: 0, challengeFrom: '', challengeDone: '' }
    : { challenge: prev.challenge, challengeFrom: prev.challengeFrom, challengeDone: prev.challengeDone };   // guarda el que ya cumplió
  if (active) return { challenge: n, challengeFrom: prev.challengeFrom, challengeDone: '' };
  return { challenge: n, challengeFrom: keyOf(today()), challengeDone: '' };
}

function fillForm(h) {
  F('name').value = h?.name || '';
  F('emoji').value = h?.emoji || '';
  F('goal').value = h?.goal || 'build';
  F('type').value = h?.type || 'check';
  F('target').value = h && h.type === 'count' ? h.target : (h?.goal === 'quit' ? 2 : 8);
  F('unit').value = h?.unit || '';
  F('step').value = h?.step || 1;
  F('freq').value = h?.freq || 'daily';
  F('times').value = h?.times || 3;
  F('timeOfDay').value = h?.timeOfDay || 'any';
  F('reminder').value = h?.reminder || '';
  F('why').value = h?.why || '';
  F('saving').value = h?.saving || '';
  F('challenge').value = h && h.challenge && !h.challengeDone ? h.challenge : 0;   // un reto ya cumplido no se muestra: se elige otro
  formColor = h?.color || COLORS[state.habits.length % COLORS.length];
  formDays = new Set(h?.days?.length ? h.days : [1, 3, 5]);
}

function openHabitForm(h) {
  closeMenu();
  editingId = h ? h.id : null;
  $('#habitDialogTitle').textContent = h ? 'Editar hábito' : 'Nuevo hábito';
  $('#templatesField').hidden = !!h;
  $('#formError').hidden = true;
  fillForm(h);
  paintForm();
  dialog.showModal();
  if (h) F('name').focus();
}

function applyTemplate(i) {
  const t = TEMPLATES[i]; if (!t) return;
  fillForm({ ...t, id: 'tmp', step: t.step || 1, days: t.days || [], times: t.times || 3 });
  if (t.color) formColor = t.color;
  paintForm();
  F('name').focus();
}

function submitHabit(e) {
  e.preventDefault();
  const err = msg => { const el = $('#formError'); el.textContent = msg; el.hidden = false; };
  const name = F('name').value.trim();
  const goal = F('goal').value, type = F('type').value, freq = F('freq').value;
  const target = Number(F('target').value), step = Number(F('step').value), times = Number(F('times').value);
  if (!name) { err('Poné un nombre al hábito.'); F('name').focus(); return; }
  if (type === 'count' && goal === 'build' && !(target > 0)) { err('La meta tiene que ser mayor a 0.'); return; }
  if (type === 'count' && goal === 'quit' && !(target >= 0)) { err('El máximo no puede ser negativo.'); return; }
  if (type === 'count' && !(step > 0)) { err('El "sumar de a" tiene que ser mayor a 0.'); return; }
  if (freq === 'days' && !formDays.size) { err('Elegí al menos un día.'); return; }
  if (freq === 'weekly' && !(times >= 1 && times <= 7)) { err('Las veces por semana van de 1 a 7.'); return; }

  const data = {
    name, emoji: F('emoji').value.trim(), color: formColor, type, goal,
    target: type === 'count' ? target : 1, unit: F('unit').value, step,
    freq, days: [...formDays], times: Math.round(times) || 1,
    timeOfDay: F('timeOfDay').value, reminder: goal === 'quit' ? '' : F('reminder').value, why: F('why').value,
    saving: goal === 'quit' ? Number(F('saving').value) || 0 : 0,
    ...challengeFromForm(freq === 'weekly' ? 0 : Number(F('challenge').value) || 0),
  };
  if (editingId) {
    const h = habitById(editingId);
    Object.assign(h, cleanHabit({ ...h, ...data }));
    toast('Hábito actualizado');
  } else {
    state.habits.push(cleanHabit({ ...data, id: uid(), createdAt: keyOf(today()) }));
    toast('Hábito creado');
  }
  dialog.close();
  commit();
}

/* ---------------------------- Diálogo de información ---------------------------- */
const INFO_ACTIONS = '<button type="button" class="btn primary" data-action="close-dialog">Entendido</button>';
function openInfo(html, actions = INFO_ACTIONS) {
  closeMenu();
  $('#infoBody').innerHTML = html;
  $('#infoDialog .modal-actions').innerHTML = actions;
  const d = $('#infoDialog'), wrap = $('#infoBody').closest('.info-wrap');
  if (wrap) wrap.scrollTop = 0;
  if (!d.open) d.showModal();   // puede llamarse con la ventanita ya abierta (por ejemplo, al cambiar de año)
}

/* ---------------------------- Menú "⋯" de cada hábito ---------------------------- */
function closeMenu() { $('#menu')?.remove(); }

/* ---------------------------- Temporizador (hábitos medidos en minutos) ---------------------------- */
let timer = null;   // { id, k, start, acc, running, goalMs, reached }
const isTimerHabit = h => h.type === 'count' && !isQuit(h) && /^min/i.test(h.unit.trim());
const timerElapsed = () => timer ? timer.acc + (timer.running ? Date.now() - timer.start : 0) : 0;
const mmss = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

function startTimer(h) {
  if (timer) return;
  const k = keyOf(today());
  const left = Math.max(0, h.target - getVal(h, k));
  timer = { id: h.id, k, start: Date.now(), acc: 0, running: true, goalMs: left * 60000, reached: left <= 0 };
  const el = document.createElement('div');
  el.id = 'timer'; el.className = 'timer-panel'; el.setAttribute('role', 'timer');
  el.style.setProperty('--hc', h.color);
  document.body.appendChild(el);
  paintTimer();
  timer.tick = setInterval(tickTimer, 500);
}

function tickTimer() {
  if (!timer) return;
  if (!timer.reached && timer.goalMs > 0 && timerElapsed() >= timer.goalMs) {
    timer.reached = true;
    const h = habitById(timer.id);
    playSound('done');
    if (h) notify('⏱ ¡Llegaste a tu meta!', `${h.emoji ? h.emoji + ' ' : ''}${h.name}: ${fmtNum(h.target)} ${h.unit}. Podés seguir o terminar.`);
  }
  paintTimer();
}

function paintTimer() {
  const el = $('#timer'), h = timer && habitById(timer.id);
  if (!el) return;
  if (!h || h.archived) { stopTimer(); return; }   // borraron o archivaron el hábito mientras corría
  const ms = timerElapsed();
  const sub = timer.goalMs <= 0 ? 'Ya cumpliste la meta de hoy: todo suma igual.'
    : timer.reached ? '¡Meta alcanzada! 🎉'
    : `Te faltan ${mmss(timer.goalMs - ms)} para la meta`;
  const bar = timer.goalMs > 0 ? Math.min(1, ms / timer.goalMs) : 1;
  el.innerHTML = `
    <div class="timer-head"><span>⏱ ${esc(h.emoji)} ${esc(h.name)}</span>
      <button class="icon-btn ghost" data-action="timer-cancel" title="Descartar" aria-label="Descartar temporizador">✕</button></div>
    <div class="timer-time ${timer.running ? '' : 'paused'}">${mmss(ms)}</div>
    <div class="timer-bar"><span style="width:${bar * 100}%"></span></div>
    <div class="timer-sub">${sub}</div>
    <div class="timer-actions">
      <button class="btn small" data-action="timer-toggle">${timer.running ? '⏸ Pausar' : '▶ Seguir'}</button>
      <button class="btn small primary" data-action="timer-finish">✓ Terminar y sumar</button>
    </div>`;
}

function toggleTimer() {
  if (!timer) return;
  if (timer.running) { timer.acc += Date.now() - timer.start; timer.running = false; }
  else { timer.start = Date.now(); timer.running = true; }
  paintTimer();
}

function stopTimer() {
  if (!timer) return;
  clearInterval(timer.tick);
  timer = null;
  $('#timer')?.remove();
}

/** Suma los minutos del temporizador al hábito. silent = al cerrar la app (sin avisos ni redibujar). */
function finishTimer({ silent = false } = {}) {
  if (!timer) return;
  const h = habitById(timer.id), k = timer.k, mins = Math.round(timerElapsed() / 60000);
  stopTimer();
  if (!h) return;
  if (mins < 1) { if (!silent) toast('Menos de un minuto: no se sumó nada'); return; }
  if (silent) { setVal(h, k, getVal(h, k) + mins); save(); return; }
  toast(`⏱ Sumaste ${mins} min a ${h.name}`);
  changeValue(h, k, getVal(h, k) + mins);   // si con esto se cumple la meta o una racha, el festejo tapa el aviso
}

function openMenu(btn, h) {
  closeMenu();
  const k = ui.date, skipped = isSkipped(h, k);
  const items = [];
  if (isTimerHabit(h) && !skipped && k === keyOf(today()) && !timer) items.push(['timer-start', '⏱ Usar temporizador']);
  if (h.type === 'count' && !isQuit(h) && !isDone(h, k) && !skipped) items.push(['fill', `✓ Completar la meta (${fmtNum(h.target)} ${esc(h.unit)})`]);
  if (!isQuit(h) && h.freq !== 'weekly' && k >= h.createdAt) {
    items.push(skipped ? ['unskip', '↩️ Quitar el salto'] : ['skip', '⏭ Saltar este día (no corta la racha)']);
  }
  if (getVal(h, k) > 0) items.push(['clear', '🧹 Borrar lo registrado este día']);
  items.push(['scope', '📊 Ver estadísticas'], ['edit', '✏️ Editar hábito']);
  const m = document.createElement('div');
  m.id = 'menu'; m.className = 'menu'; m.setAttribute('role', 'menu'); m.dataset.for = h.id;
  m.innerHTML = items.map(([a, l]) => `<button type="button" role="menuitem" data-action="${a}" data-id="${h.id}">${l}</button>`).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  const top = r.bottom + 6 + mh > innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6;
  m.style.top = `${top}px`;
  m.style.left = `${clamp(r.right - mw, 8, innerWidth - mw - 8)}px`;
  m.querySelector('button')?.focus();
}

/* ---------------------------- Acciones ---------------------------- */
function loadExamples() {
  const k = keyOf(today());
  for (const i of [0, 2, 4, 1, 12]) state.habits.push(cleanHabit({ ...TEMPLATES[i], id: uid(), createdAt: k }));
  commit();
  toast('Ejemplos cargados: editalos o borralos cuando quieras');
}

async function exportData() {
  const name = `dailio-copia-${keyOf(today())}.json`;
  const txt = JSON.stringify(state, null, 2);
  if (IS_APP) {
    const docs = await Neutralino.os.getPath('documents').catch(() => '');
    const path = await Neutralino.os.showSaveDialog('Exportar copia de seguridad', {
      defaultPath: docs ? `${docs}/${name}` : name, filters: [{ name: 'Copia de Dailio', extensions: ['json'] }],
    });
    if (!path) return;
    await Neutralino.filesystem.writeFile(/\.json$/i.test(path) ? path : path + '.json', txt);
    toast('Copia exportada');
    return;
  }
  download(name, txt, 'application/json');
  toast('Copia exportada');
}

async function exportCSV() {
  const name = `dailio-${keyOf(today())}.csv`;
  const txt = toCSV();
  if (IS_APP) {
    const docs = await Neutralino.os.getPath('documents').catch(() => '');
    const path = await Neutralino.os.showSaveDialog('Exportar a Excel (CSV)', {
      defaultPath: docs ? `${docs}/${name}` : name, filters: [{ name: 'CSV para Excel', extensions: ['csv'] }],
    });
    if (!path) return;
    await Neutralino.filesystem.writeFile(/\.csv$/i.test(path) ? path : path + '.csv', txt);
    toast('Archivo para Excel exportado');
    return;
  }
  download(name, txt, 'text/csv;charset=utf-8');
  toast('Archivo para Excel exportado');
}

function download(name, txt, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(txt instanceof Blob ? txt : new Blob([txt], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------------------- Compartir el progreso (imagen) ---------------------------- */
let shareCanvas = null, shareName = '';
const canvasBlob = c => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('sin imagen')), 'image/png'));

function openShare(h) {
  showShare(shareData(h), '📸 Compartí tu progreso', `dailio-progreso-${keyOf(today())}.png`);
}

/** Resumen anual en una ventanita (con selector de año y botón para compartirlo) */
function openYearReview(y) {
  const r = yearReview(y);
  if (!r) { toast(`Todavía no hay nada registrado en ${y}`); return; }
  openInfo(yearHTML(r));
}

function showShare(data, title, fileName) {
  shareCanvas = drawShareImage(data);
  shareName = fileName;
  openInfo(`<h2>${title}</h2>
    <p class="muted">Guardá la imagen o copiala para pegarla en WhatsApp, Instagram o donde quieras.</p>
    <img class="share-preview" src="${shareCanvas.toDataURL('image/png')}" alt="Imagen con tu progreso en Dailio">
    <div class="actions">
      <button class="btn primary" data-action="share-save">💾 Guardar imagen</button>
      <button class="btn" data-action="share-copy">📋 Copiar</button>
    </div>`);
}

/** Guarda la imagen: en el programa pregunta dónde (arranca en Imágenes); en el navegador la descarga. */
async function saveShareImage() {
  if (!shareCanvas) return;
  const name = shareName || `dailio-progreso-${keyOf(today())}.png`;
  const blob = await canvasBlob(shareCanvas);
  if (IS_APP) {
    const pics = await Neutralino.os.getPath('pictures').catch(() => '');
    const path = await Neutralino.os.showSaveDialog('Guardar imagen', {
      defaultPath: pics ? `${pics}/${name}` : name, filters: [{ name: 'Imagen PNG', extensions: ['png'] }],
    });
    if (!path) return;
    await Neutralino.filesystem.writeBinaryFile(/\.png$/i.test(path) ? path : path + '.png', await blob.arrayBuffer());
    toast('Imagen guardada 📸');
    return;
  }
  download(name, blob);
  toast('Imagen descargada 📸');
}

async function copyShareImage() {
  try {
    const blob = await canvasBlob(shareCanvas);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast('Imagen copiada: pegala con Ctrl+V donde quieras');
  } catch (e) {
    console.warn(e);
    toast('⚠️ No se pudo copiar. Probá con "Guardar imagen".');
  }
}

function importData(file) {
  const r = new FileReader();
  r.onload = async () => {
    let data;
    try { data = normalize(JSON.parse(r.result)); } catch { toast('⚠️ El archivo no es una copia válida de Dailio'); return; }
    if (!await ask(`Se van a reemplazar tus datos actuales por ${data.habits.length} hábitos del archivo. ¿Continuar?`)) return;
    data.meta.achievementsInit = true;
    data.meta.lastSeenVersion = APP_VERSION;
    state = data;
    checkAchievements();
    save(); applyTheme(); render(); toast('Datos importados');
  };
  r.readAsText(file);
}

function moveHabit(id, dir) {
  const act = state.habits.filter(h => !h.archived);
  const i = act.findIndex(h => h.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= act.length) return;
  const a = state.habits.indexOf(act[i]), b = state.habits.indexOf(act[j]);
  [state.habits[a], state.habits[b]] = [state.habits[b], state.habits[a]];
  save(); render();
}

function moveHabitTo(id, targetId, after) {
  if (id === targetId) return;
  const from = state.habits.findIndex(h => h.id === id);
  if (from < 0) return;
  const [h] = state.habits.splice(from, 1);
  let to = state.habits.findIndex(x => x.id === targetId);
  if (to < 0) { state.habits.splice(from, 0, h); return; }
  if (after) to++;
  state.habits.splice(to, 0, h);
  save(); render();
}

async function deleteHabit(h) {
  if (!await ask(`¿Eliminar "${h.name}" y todo su historial?\n\nSi solo querés pausarlo, usá "Archivar".`)) return;
  const index = state.habits.indexOf(h);
  const backup = { habit: { ...h }, log: {}, skips: {} };
  for (const [k, day] of Object.entries(state.log)) if (h.id in day) backup.log[k] = day[h.id];
  for (const [k, day] of Object.entries(state.skips)) if (h.id in day) backup.skips[k] = 1;
  state.habits = state.habits.filter(x => x.id !== h.id);
  for (const k of Object.keys(backup.log)) { delete state.log[k][h.id]; if (!Object.keys(state.log[k]).length) delete state.log[k]; }
  for (const k of Object.keys(backup.skips)) { delete state.skips[k][h.id]; if (!Object.keys(state.skips[k]).length) delete state.skips[k]; }
  save(); render();
  toast(`"${h.name}" eliminado`, { label: 'Deshacer', run: () => {
    if (habitById(backup.habit.id)) return;
    state.habits.splice(Math.min(index, state.habits.length), 0, backup.habit);
    for (const [k, v] of Object.entries(backup.log)) (state.log[k] ||= {})[backup.habit.id] = v;
    for (const k of Object.keys(backup.skips)) (state.skips[k] ||= {})[backup.habit.id] = 1;
    save(); render(); toast('Hábito recuperado');
  } });
}

function goView(v) {
  if (ui.mini) exitMini();   // desde el modo mini, ir a otra pestaña vuelve a la ventana grande
  closeMenu();
  ui.view = v;
  if (v === 'stats' && ui.scope !== 'all' && !habitById(ui.scope)) ui.scope = 'all';
  render();
  window.scrollTo(0, 0);
}

function gotoDay(k) {
  if (!isKey(k) || k > keyOf(today())) return;
  ui.date = k; ui.view = 'hoy';
  render();
}

function shiftDay(n) {
  const k = keyOf(addDays(parseKey(ui.date), n));
  if (k <= keyOf(today())) { ui.date = k; render(); }
}

/** Semana anterior o siguiente (vista Semana y flechas de la tira). No pasa de la semana actual. */
function shiftWeek(n) {
  const next = addDays(parseKey(ui.date), 7 * n), t = today();
  if (n > 0 && keyOf(weekStart(next)) > keyOf(weekStart(t))) return;
  ui.date = keyOf(next > t ? t : next); render();
}

/** Atajo 1–9 y click rápido: marca o suma el hábito */
function quickAction(h) {
  const k = ui.date;
  if (!h || isSkipped(h, k)) return;
  changeValue(h, k, h.type === 'check' ? (getVal(h, k) >= 1 ? 0 : 1) : getVal(h, k) + h.step);
}

async function setSetting(key, value) {
  const s = state.settings;
  if (key === 'closeToTray') {
    s.closeToTray = value;
    if (value) {
      if (!await setupTray()) { s.closeToTray = false; toast('⚠️ No se pudo crear el ícono de la bandeja'); }
    } else if (s.autostart) {
      s.autostart = false; await setAutostart(false);
    }
  } else if (key === 'autostart') {
    if (value && !s.closeToTray) { toast('Primero activá "Seguir en segundo plano al cerrar"'); render(); return; }
    if (await setAutostart(value)) { s.autostart = value; toast(value ? 'Dailio va a iniciar con Windows' : 'Dailio ya no inicia con Windows'); }
    else toast('⚠️ No se pudo cambiar el inicio con Windows');
  } else if (key === 'checkUpdates') {
    s.checkUpdates = value;
    if (value) setTimeout(() => checkForUpdate(), 300);
  } else if (key === 'notifications') {
    s.notifications = value;
    if (value && !IS_APP && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission().catch(() => {});
  } else {
    s[key] = value;
  }
  save(); applyTheme(); render();
}

/* ---------------------------- Eventos ---------------------------- */
document.addEventListener('click', async e => {
  if (!e.target.closest('#menu') && !e.target.closest('[data-action="menu"]')) closeMenu();

  const tab = e.target.closest('.tab');
  if (tab) { goView(tab.dataset.view); return; }

  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const id = el.dataset.id, h = id ? habitById(id) : null;
  // Los casilleros de la vista Semana traen su propia fecha (data-k); el resto usa el día que se está viendo
  const k = isKey(el.dataset.k) && el.dataset.k <= keyOf(today()) ? el.dataset.k : ui.date;
  const action = el.dataset.action;
  if (el.closest('#menu')) closeMenu();

  switch (action) {
    case 'view': goView(el.dataset.view); break;
    case 'goto-day': gotoDay(el.dataset.date); break;
    case 'mini-enter': enterMini(); break;
    case 'mini-exit': exitMini(); break;
    case 'update-check': checkForUpdate({ manual: true }); break;
    case 'update-open': openUpdatePrompt(); break;
    case 'update-install': installUpdate(); break;
    case 'update-later': {
      const m = runtime.update.manifest;
      if (m) { state.meta.updateDismissed = `${m.version}|${keyOf(today())}`; save(); }
      el.closest('dialog')?.close();
      toast('Te lo vuelvo a preguntar mañana. También podés actualizar desde Ajustes.');
      paintUpdateBadge();
      break;
    }
    case 'open-day': state.settings.todayView = 'day'; save(); gotoDay(el.dataset.date); break;
    case 'today-view': state.settings.todayView = el.dataset.v === 'week' ? 'week' : 'day'; save(); render(); break;
    case 'day-today': ui.date = keyOf(today()); render(); break;
    case 'week-prev': shiftWeek(-1); break;
    case 'week-next': shiftWeek(1); break;
    case 'toggle': if (h) changeValue(h, k, getVal(h, k) >= 1 ? 0 : 1); break;
    case 'inc': if (h) changeValue(h, k, getVal(h, k) + h.step); break;
    case 'dec': if (h) { setVal(h, k, getVal(h, k) - h.step); commit(); } break;
    case 'fill': if (h) changeValue(h, k, Math.max(getVal(h, k), h.target)); break;
    case 'wk-count': {   // vista Semana: completa la meta de ese día, o la borra (con deshacer) si ya estaba
      if (!h) break;
      const before = getVal(h, k);
      if (before < h.target) { changeValue(h, k, h.target); break; }
      setVal(h, k, 0); commit();
      toast(`Borrado: ${fmtNum(before)} ${h.unit} el ${shortDate(parseKey(k))}`, { label: 'Deshacer', run: () => { setVal(h, k, before); commit(); } });
      break;
    }
    case 'clear': if (h) { setVal(h, k, 0); commit(); } break;
    case 'skip': if (h) { setSkip(h, k, true); commit(); toast('Saltado: este día no corta tu racha'); } break;
    case 'unskip': if (h) { setSkip(h, k, false); commit(); } break;
    case 'menu': if (h) { if ($('#menu')?.dataset.for === id) closeMenu(); else openMenu(el, h); } break;
    case 'day-off':
      setDayOff(k, el.dataset.on === '1'); commit();
      toast(el.dataset.on === '1' ? 'Día libre: tus rachas siguen a salvo' : 'Día libre quitado');
      break;
    case 'mood': setMood(k, Number(el.dataset.v)); commit(); break;
    case 'scope': if (h) { ui.scope = id; goView('stats'); } break;
    case 'new-habit': openHabitForm(null); break;
    case 'load-examples': loadExamples(); break;
    case 'new-from-template': openHabitForm(null); applyTemplate(Number(el.dataset.i)); break;
    case 'heat-range': ui.heatWeeks = Number(el.dataset.w) === 53 ? 53 : 26; render(); break;
    case 'share': openShare(ui.scope !== 'all' ? habitById(ui.scope) : null); break;
    case 'share-save': saveShareImage().catch(e => { console.error(e); toast('⚠️ No se pudo guardar la imagen'); }); break;
    case 'share-copy': copyShareImage(); break;
    case 'year-review': openYearReview(Number(el.dataset.y) || today().getFullYear()); break;
    case 'share-year': {
      const r = yearReview(Number(el.dataset.y));
      if (r) showShare(yearShareData(r), `📸 Compartí tu ${r.year}`, `dailio-${r.year}.png`);
      break;
    }
    case 'dismiss-year': state.meta.lastYearReview = String(el.dataset.y || ''); save(); render(); break;
    case 'pause-add': {
      const from = $('#pauseFrom')?.value, to = $('#pauseTo')?.value;
      if (!isKey(from) || !isKey(to)) { toast('Elegí las dos fechas'); break; }
      if (from > to) { toast('La fecha "hasta" tiene que ser igual o posterior a "desde"'); break; }
      if (!addPause(from, to)) { toast(`Una pausa puede durar hasta ${MAX_PAUSE_DAYS} días`); break; }
      commit();
      toast(`🏖️ Listo: tus hábitos quedan en pausa del ${shortDate(parseKey(from))} al ${shortDate(parseKey(to))}`);
      break;
    }
    case 'pause-end': endPause(el.dataset.from); commit(); toast('Pausa terminada: ¡a seguir! 💪'); break;
    case 'edit': if (h) openHabitForm(h); break;
    case 'up': moveHabit(id, -1); break;
    case 'down': moveHabit(id, 1); break;
    case 'archive':
      if (h) {
        h.archived = !h.archived; save(); render();
        toast(h.archived ? 'Hábito archivado' : 'Hábito restaurado', { label: 'Deshacer', run: () => { h.archived = !h.archived; save(); render(); } });
      }
      break;
    case 'delete': if (h) deleteHabit(h); break;
    case 'theme': state.settings.theme = id; save(); applyTheme(); render(); break;
    case 'accent': state.settings.accent = id; save(); applyTheme(); render(); break;
    case 'export': exportData().catch(() => toast('⚠️ No se pudo exportar')); break;
    case 'export-csv': exportCSV().catch(() => toast('⚠️ No se pudo exportar')); break;
    case 'import': $('#importInput').click(); break;
    case 'open-folder': Neutralino.os.execCommand(`explorer "${runtime.dataDir.replace(/\//g, '\\')}"`, { background: true }); break;
    case 'restore': restoreBackup(el.dataset.name); break;
    case 'reset':
      if (await ask('¿Borrar TODOS los hábitos y su historial? Esto no se puede deshacer.') &&
          await ask('Última confirmación: ¿seguro? Te recomendamos exportar una copia antes.')) {
        const keep = state.settings, meta = state.meta;
        state = defaultState(); state.settings = keep; state.meta = { ...meta, achievementsInit: true };
        save(); render(); toast('Datos borrados');
      }
      break;
    case 'notif-permission':
      if ('Notification' in window) { await Notification.requestPermission().catch(() => {}); render(); }
      break;
    case 'test-notif':
      if (!IS_APP && (!('Notification' in window) || Notification.permission !== 'granted')) { toast('Primero permití las notificaciones del navegador'); break; }
      notify('🔔 Dailio', '¡Así se ven tus recordatorios!');
      toast('Notificación enviada');
      break;
    case 'clear-summary': state.settings.summaryTime = ''; save(); render(); break;
    case 'help': openInfo(helpHTML()); break;
    case 'news': openInfo(newsHTML()); break;
    case 'close-dialog': el.closest('dialog')?.close(); break;
    case 'timer-start': if (h) startTimer(h); break;
    case 'timer-toggle': toggleTimer(); break;
    case 'timer-finish': finishTimer(); break;
    case 'timer-cancel':
      if (timerElapsed() < 60000 || await ask(`¿Descartar ${mmss(timerElapsed())} del temporizador sin sumarlos?`)) stopTimer();
      break;
    case 'dismiss-review': state.meta.lastWeekReview = keyOf(weekStart(today())); save(); render(); break;
    case 'backup-folder': chooseBackupFolder().catch(() => toast('⚠️ No se pudo elegir la carpeta')); break;
    case 'backup-folder-clear': state.settings.backupFolder = ''; save(); render(); toast('Ya no se guardan copias en esa carpeta'); break;
  }
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.setting) { setSetting(el.dataset.setting, el.checked); return; }
  switch (el.dataset.input) {
    case 'count': {
      const h = habitById(el.dataset.id);
      const v = Number(String(el.value).replace(',', '.'));
      if (h) changeValue(h, ui.date, Number.isFinite(v) ? v : 0);
      break;
    }
    case 'scope': ui.scope = el.value; render(); break;
    case 'mode': state.settings.mode = el.value; save(); applyTheme(); render(); break;
    case 'zoom': state.settings.zoom = Number(el.value); save(); applyTheme(); break;
    case 'accent': state.settings.accent = el.value.toLowerCase(); save(); applyTheme(); render(); break;
    case 'name': state.settings.name = el.value.trim().slice(0, 30); save(); toast('¡Listo! Ahora te saludamos por tu nombre'); break;
    case 'summaryTime': state.settings.summaryTime = isTime(el.value) ? el.value : ''; save(); render(); break;
  }
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.input === 'accent') document.documentElement.style.setProperty('--accent', el.value);
  if (el.dataset.input === 'note') { setNote(ui.date, el.value); saveSoon(); }
});

document.addEventListener('focusout', e => {
  if (e.target.dataset?.input === 'note') { flushSave(); commit({ rerender: false }); }
});

document.addEventListener('keydown', e => {
  // Filas y tarjetas que se pueden tocar también responden a Enter
  if (e.key === 'Enter' && e.target.matches?.('[data-action]:not(button):not(input):not(select)')) { e.target.click(); return; }
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
    if (e.key === 'Enter' && e.target.dataset.input === 'count') e.target.blur();
    return;
  }
  if (e.key === 'Escape') { closeMenu(); return; }
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (ui.mini && !/^[1-9mM]$/.test(e.key)) return;   // en el modo mini: números para marcar y M para volver
  const key = e.key.toLowerCase();
  const weekMode = state.settings.todayView === 'week';
  if (key === 'arrowleft' && ui.view === 'hoy') { if (weekMode) shiftWeek(-1); else shiftDay(-1); e.preventDefault(); }
  else if (key === 'arrowright' && ui.view === 'hoy') { if (weekMode) shiftWeek(1); else shiftDay(1); e.preventDefault(); }
  else if (key === 's' && ui.view === 'hoy') { state.settings.todayView = weekMode ? 'day' : 'week'; save(); render(); }
  else if (/^[1-9]$/.test(key) && ui.view === 'hoy') {
    const row = document.querySelector(`[data-habit-row="${key}"]`);
    if (row) quickAction(habitById(row.dataset.id));
  }
  else if ({ h: 1, e: 1, g: 1, a: 1 }[key]) {
    if (document.activeElement?.classList.contains('tab')) document.activeElement.blur();
    goView({ h: 'hoy', e: 'stats', g: 'habitos', a: 'ajustes' }[key]);
  }
  else if (key === 'n') { e.preventDefault(); openHabitForm(null); }
  else if (key === 'm' && IS_APP) { if (ui.mini) exitMini(); else enterMini(); }
  else if (key === '?') openInfo(helpHTML());
});

// Ordenar arrastrando (pestaña Hábitos)
let dragId = null;
const dropRow = e => e.target.closest?.('[data-drag-id]');
document.addEventListener('dragstart', e => {
  const row = dropRow(e); if (!row) return;
  dragId = row.dataset.dragId; row.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
});
document.addEventListener('dragover', e => {
  const row = dropRow(e); if (!row || !dragId || row.dataset.dragId === dragId) return;
  e.preventDefault();
  const r = row.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
  document.querySelectorAll('.drop-before,.drop-after').forEach(x => { if (x !== row) x.classList.remove('drop-before', 'drop-after'); });
  row.classList.toggle('drop-after', after);
  row.classList.toggle('drop-before', !after);
});
document.addEventListener('drop', e => {
  const row = dropRow(e); if (!row || !dragId) return;
  e.preventDefault();
  moveHabitTo(dragId, row.dataset.dragId, row.classList.contains('drop-after'));
  dragId = null;
});
document.addEventListener('dragend', () => { if (dragId) { dragId = null; render(); } });

window.addEventListener('scroll', closeMenu, { passive: true });
window.addEventListener('resize', closeMenu);

$('#importInput').addEventListener('change', e => { const f = e.target.files[0]; if (f) importData(f); e.target.value = ''; });

// Formulario
form.addEventListener('submit', submitHabit);
form.addEventListener('change', e => {
  if (['type', 'freq', 'goal'].includes(e.target.name)) paintForm();
  else if (e.target.name === 'challenge') paintChallengeHint();
});
form.addEventListener('click', e => {
  const t = e.target.closest('[data-template]'); if (t) { applyTemplate(Number(t.dataset.template)); return; }
  const c = e.target.closest('[data-color]'); if (c) { formColor = c.dataset.color; paintForm(); return; }
  const d = e.target.closest('[data-day]');
  if (d) { const n = Number(d.dataset.day); formDays.has(n) ? formDays.delete(n) : formDays.add(n); paintForm(); return; }
  const em = e.target.closest('[data-emoji]'); if (em) F('emoji').value = em.dataset.emoji;
});
// Cerrar diálogos tocando afuera
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
}

// Cambios hechos en otra pestaña (solo navegador)
if (!IS_APP) {
  window.addEventListener('storage', e => {
    if (e.key === STORAGE_KEY) { state = loadBrowser(); applyTheme(); render(); }
  });
  // Si se cierra la pestaña con el temporizador andando, sus minutos se suman igual
  window.addEventListener('beforeunload', () => finishTimer({ silent: true }));
}

/* ---------------------------- Datos de demostración (solo perfil de prueba) ---------------------------- */
function loadDemo() {
  const t = today(), start = keyOf(addDays(t, -120));
  const pick = [0, 2, 4, 1, 6, 11, 12, 15];
  state.habits = pick.map((i, n) => cleanHabit({ ...TEMPLATES[i], id: 'demo' + n, createdAt: start, reminder: i === 2 ? '08:00' : '' }));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 120; i >= 1; i--) {
    const d = addDays(t, -i), k = keyOf(d);
    const good = rnd() < (i < 20 ? 0.85 : 0.65);
    for (const h of state.habits) {
      if (!isScheduled(h, d)) continue;
      if (isQuit(h)) { if (rnd() < 0.08) setVal(h, k, h.type === 'count' ? h.target + 1 : 1); else if (h.type === 'count') setVal(h, k, Math.floor(rnd() * (h.target + 1))); continue; }
      if (h.freq === 'weekly') { if (rnd() < 0.35) setVal(h, k, 1); continue; }
      if (good && rnd() < 0.85) setVal(h, k, h.type === 'count' ? h.target + Math.floor(rnd() * 2) : 1);
      else if (h.type === 'count' && rnd() < 0.5) setVal(h, k, Math.floor(rnd() * h.target));
    }
    if (rnd() < 0.7) setMood(k, clamp(Math.round(2 + rnd() * 2 + (good ? 1 : 0)), 1, 5));
    if (i === 40) setDayOff(k, true);
  }
  setVal(state.habits[1], keyOf(t), 1);
  setVal(state.habits[0], keyOf(t), 5);
  setNote(keyOf(t), 'Día tranquilo, salí a caminar.');
}

/* ---------------------------- Arranque ---------------------------- */
async function start() {
  buildFormStatic();
  if (IS_APP) {
    try {
      await initPaths();
      if (!await ensureSingleInstance()) return;
      state = await loadApp();
      runtime.justUpdated = await readUpdateMarker();   // ¿recién se instaló una versión nueva?
    } catch (e) {
      console.error(e);
      runtime.readOnly = true;   // sin datos confiables, mejor no escribir nada
      toast('⚠️ No se pudieron leer los datos');
    }
    dlog('inicio', { args: ARGS, exe: runtime.exePath, habitos: state.habits.length, soloLectura: !!runtime.readOnly });
    window.DAILIO.onClose = onWindowClose;
    Neutralino.events.on('trayMenuItemClicked', ev => onTrayClick(ev.detail && ev.detail.id));
    if (runtime.profile && hasArg('demo') && !state.habits.length) loadDemo();
  } else {
    state = loadBrowser();
  }

  applyTheme();
  // Logros: al actualizar desde una versión anterior se desbloquean en silencio
  const celebrate = state.meta.achievementsInit;
  const won = checkChallenges();          // retos completados mientras estaba cerrado (por ejemplo, al importar): sin festejo
  const fresh = checkAchievements();
  const upgrading = state.meta.lastSeenVersion !== APP_VERSION;
  const showNews = upgrading && state.habits.length > 0;
  state.meta.achievementsInit = true;
  state.meta.lastSeenVersion = APP_VERSION;
  if (fresh.length || won.length || !celebrate || upgrading) save();
  const r = dayRate(today());
  wasPerfectToday = r != null && r >= 1;

  const v = argVal('vista');
  if (runtime.profile && v && ['hoy', 'stats', 'habitos', 'ajustes'].includes(v)) ui.view = v;
  render();
  if (celebrate && fresh.length) celebrateAchievements(fresh);
  if (IS_APP) $('#miniBtn').hidden = false;

  if (!runtime.readOnly) await dailyBackup();
  if (IS_APP) {
    if (state.settings.closeToTray) await setupTray();
    // Al iniciar con Windows arranca oculto (solo en la bandeja). Sin bandeja, la ventana tiene que verse sí o sí.
    const hidden = hasArg('oculto') && runtime.trayReady && !runtime.justUpdated;
    if (hidden) { await Neutralino.window.hide().catch(() => {}); runtime.hidden = true; }
    else await Neutralino.window.show().catch(() => {});
    dlog('ventana', { bandeja: runtime.trayReady, oculta: hidden });
    syncAutostart();
    syncInstalledVersion();
  }
  window.DAILIO.ready = true;
  if (ui.view === 'ajustes') render();          // ya están las copias automáticas

  const updated = runtime.justUpdated ? await finishUpdate(runtime.justUpdated) : false;
  if (updated) openInfo(updatedHTML(runtime.justUpdated));
  else if (showNews && !hasArg('oculto') && !argVal('captura')) openInfo(newsHTML());

  checkReminders();
  setInterval(checkReminders, 30_000);
  setTimeout(warmUpAudio, 1500);

  // Versiones nuevas: al abrir, cada 6 horas y cuando vuelve internet
  if (updatesOn()) {
    $('#infoDialog').addEventListener('cancel', e => { if (runtime.update.state === 'installing') e.preventDefault(); });
    setTimeout(() => checkForUpdate(), runtime.justUpdated ? 60_000 : 5000);
    setInterval(() => checkForUpdate(), UPDATE_EVERY);
    window.addEventListener('online', () => { if (Date.now() - runtime.update.checkedAt > 60_000) checkForUpdate(); });
  }

  // Al pasar la medianoche con la app abierta, actualizar "hoy"
  let lastToday = keyOf(today());
  setInterval(() => {
    const k = keyOf(today());
    if (k === lastToday) return;
    if (ui.date === lastToday) ui.date = k;
    lastToday = k;
    wasPerfectToday = false;
    dailyBackup();
    refreshTray();
    render();
  }, 60_000);

  // Pruebas automáticas del programa (solo perfil de prueba): cerrar solo después de N segundos
  const autoQuit = Number(argVal('salir-en'));
  if (IS_APP && runtime.profile && autoQuit > 0) setTimeout(quitApp, autoQuit * 1000);
  // Guarda la imagen para compartir en un archivo: --imagen=C:/ruta/archivo.png (y --habito=N para la del N.º hábito)
  const shareOut = argVal('imagen');
  if (IS_APP && runtime.profile && shareOut) setTimeout(async () => {
    try {
      const n = Number(argVal('habito')), h = n > 0 ? activeHabits()[n - 1] : null;
      const blob = await canvasBlob(drawShareImage(shareData(h)));
      await Neutralino.filesystem.writeBinaryFile(shareOut, await blob.arrayBuffer());
      dlog('imagen', shareOut);
    } catch (e) { dlog('imagen falló', String(e && e.message || e)); }
  }, 1000);
  // Simula clics en el menú de la bandeja: --clic-bandeja=2 toca el 2.º hábito de la lista
  const trayClick = Number(argVal('clic-bandeja'));
  if (IS_APP && runtime.profile && trayClick > 0) setTimeout(() => {
    const items = trayItems().filter(i => i.id && i.id.startsWith('h:'));
    const it = items[trayClick - 1];
    dlog('bandeja antes', trayItems().map(i => `${i.isChecked ? '[x]' : ''}${i.text}`));
    if (it) onTrayClick(it.id);
    setTimeout(() => dlog('bandeja despues', trayItems().map(i => `${i.isChecked ? '[x]' : ''}${i.text}`)), 800);
  }, 2000);

  // Modo mini para pruebas: --mini
  if (IS_APP && runtime.profile && hasArg('mini')) await enterMini();

  // Captura de pantalla para pruebas (solo perfil de prueba)
  const shot = argVal('captura');
  if (IS_APP && runtime.profile && shot) {
    const down = Number(argVal('bajar'));
    if (down > 0) setTimeout(() => window.scrollTo(0, down), 300);
    await sleep(1500);
    try { await Neutralino.window.snapshot(shot); dlog('captura', shot); } catch (e) { dlog('captura falló', String(e && e.message || e)); }
    if (hasArg('salir')) quitApp();
  }
}

start();
