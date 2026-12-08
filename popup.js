(() => {
  const { DUR, store, hoy, defaultTimer, finishIfDue, etiquetaSemana } = PT;
  const $ = (id) => document.getElementById(id);
  const hasChrome = typeof chrome !== 'undefined' && chrome.alarms;
  let state = { timer: defaultTimer(), pomos: {}, tasks: [], anon: '', consent: false, endpoint: '', classroom: null };
  let tick = null;

  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  const uid = () => Math.random().toString(36).slice(2, 10);

  // ---- semana (lunes a domingo, hora local) ----
  function rangoSemana(d = new Date()) {
    const ini = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const fin = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 7);
    return [ini, fin];
  }
  // Datos de Classroom vigentes (de esta misma semana), si ya se leyeron.
  function classroomVigente() {
    const c = state.classroom;
    return c && c.semana === etiquetaSemana() ? c : null;
  }

  function resumen() {
    const [ini, fin] = rangoSemana();
    const c = classroomVigente();
    if (c) {
      let pomosSem = 0;
      Object.entries(state.pomos).forEach(([f, n]) => { const d = new Date(f + 'T12:00:00'); if (d >= ini && d < fin) pomosSem += n; });
      // Classroom no marca las entregas tardías en sus listas: "a tiempo" = hechas; "tarde" = vencidas sin entregar.
      return { ok: c.hechas, late: c.faltantes, pend: c.pendientes, total: c.hechas + c.faltantes + c.pendientes, pomosSem };
    }
    const delaSemana = state.tasks.filter((t) => { const d = new Date(t.due); return d >= ini && d < fin; });
    let ok = 0, late = 0, pend = 0;
    delaSemana.forEach((t) => {
      if (!t.doneAt) { pend++; return; }
      (new Date(t.doneAt) <= new Date(t.due)) ? ok++ : late++;
    });
    let pomosSem = 0;
    Object.entries(state.pomos).forEach(([f, n]) => { const d = new Date(f + 'T12:00:00'); if (d >= ini && d < fin) pomosSem += n; });
    return { ok, late, pend, total: delaSemana.length, pomosSem };
  }

  function payload() {
    const r = resumen();
    return {
      codigo: state.anon,
      semana: etiquetaSemana(),
      pomodoros: r.pomosSem,
      tareas_total: r.total,
      a_tiempo: r.ok,
      tarde: r.late,
      pendientes: r.pend,
    };
  }

  // ---- render ----
  function renderTimer() {
    const t = state.timer;
    const rest = t.running && t.endsAt ? Math.max(0, Math.round((t.endsAt - Date.now()) / 1000)) : t.remaining;
    $('time').textContent = fmt(rest);
    $('start').textContent = t.running ? 'Pausar' : (t.remaining < DUR[t.mode] * 60 ? 'Continuar' : 'Iniciar');
    document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === t.mode));
    document.title = t.running ? `${fmt(rest)} · Pomodoro` : 'Pomodoro Tracker';
  }

  function renderTasks() {
    const ul = $('task-list');
    ul.innerHTML = '';
    const orden = [...state.tasks].sort((a, b) => new Date(a.due) - new Date(b.due));
    orden.forEach((t) => {
      const li = document.createElement('li');
      li.className = t.doneAt ? 'done' : '';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = !!t.doneAt; cb.setAttribute('aria-label', 'Marcar como entregada: ' + t.name);
      cb.addEventListener('change', async () => { t.doneAt = cb.checked ? new Date().toISOString() : null; await save(); render(); });
      const box = document.createElement('span');
      box.className = 'name';
      const due = new Date(t.due).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      box.innerHTML = '';
      box.append(document.createTextNode(t.name));
      const sm = document.createElement('small');
      sm.textContent = 'Entrega: ' + due;
      box.append(sm);
      li.append(cb, box);
      if (t.doneAt) {
        const bd = document.createElement('span');
        const ok = new Date(t.doneAt) <= new Date(t.due);
        bd.className = 'badge ' + (ok ? 'ok' : 'late');
        bd.textContent = ok ? 'a tiempo' : 'tarde';
        li.append(bd);
      }
      const del = document.createElement('button');
      del.className = 'del'; del.textContent = '×'; del.setAttribute('aria-label', 'Borrar tarea: ' + t.name);
      del.addEventListener('click', async () => { state.tasks = state.tasks.filter((x) => x.id !== t.id); await save(); render(); });
      li.append(del);
      ul.append(li);
    });
  }

  function renderStats() {
    const r = resumen();
    $('st-ok').textContent = r.ok; $('st-late').textContent = r.late; $('st-pend').textContent = r.pend;
    const cr = !!classroomVigente();
    $('st-ok-l').textContent = cr ? 'hechas' : 'a tiempo';
    $('st-late-l').textContent = cr ? 'faltantes' : 'tarde';
    $('st-pend-l').textContent = cr ? 'asignadas' : 'pendientes';
    $('pomos-hoy').textContent = state.pomos[hoy()] || 0;
    $('pomos-sem').textContent = r.pomosSem;
    $('preview').textContent = JSON.stringify(payload(), null, 2);
    $('anon').textContent = state.anon;
  }

  function render() { renderTimer(); renderTasks(); renderStats(); }
  const save = () => store.set({ timer: state.timer, pomos: state.pomos, tasks: state.tasks, anon: state.anon, consent: state.consent, endpoint: state.endpoint, classroom: state.classroom });

  // ---- Classroom ----
  const MOTIVOS = {
    'sin-extension': 'Esto solo funciona con la extensión instalada en Chrome.',
    login: 'No hay sesión iniciada en Classroom. Entra a classroom.google.com con tu cuenta y vuelve a intentar.',
    timeout: 'Classroom tardó demasiado en cargar. Intenta de nuevo.',
    error: 'No se pudo leer Classroom. Intenta de nuevo.',
    ocupado: 'Ya se está leyendo Classroom. Espera unos segundos.',
  };
  function textoEstado(e) {
    if (!e) return '';
    if (e.leyendo) return 'Leyendo tu Classroom… se abrirán pestañas unos segundos. Si esta ventana se cierra, vuelve a abrirla.';
    if (e.ok) return `Listo: ${e.hechas} hechas, ${e.faltantes} faltantes y ${e.pendientes} asignadas esta semana.`;
    const det = e.detalle && Object.keys(e.detalle).length ? ' (' + Object.entries(e.detalle).map(([k, v]) => k + ': ' + v).join(', ') + ')' : '';
    return (MOTIVOS[e.motivo] || MOTIVOS.error) + det;
  }
  async function leerClassroom() {
    $('cr-read').disabled = true;
    $('cr-msg').textContent = textoEstado({ leyendo: true });
    let r;
    if (hasChrome && chrome.runtime && chrome.runtime.sendMessage) {
      try { r = await chrome.runtime.sendMessage({ type: 'leer-classroom' }); } catch (e) { r = null; }
    } else {
      r = await PTClassroom.leerClassroom();
    }
    await recargarClassroom();
    if (r) $('cr-msg').textContent = textoEstado(r);
    $('cr-read').disabled = false;
  }
  async function recargarClassroom() {
    const d = await store.get(['classroom', 'crEstado']);
    state.classroom = d.classroom || null;
    if (d.crEstado) $('cr-msg').textContent = textoEstado(d.crEstado);
    $('cr-read').disabled = !!(d.crEstado && d.crEstado.leyendo);
    render();
  }

  // ---- temporizador ----
  async function start() {
    const t = state.timer;
    t.running = true;
    t.endsAt = Date.now() + t.remaining * 1000;
    await save();
    if (hasChrome) chrome.alarms.create('pomodoro', { when: t.endsAt });
    render();
  }
  async function pause() {
    const t = state.timer;
    t.remaining = Math.max(1, Math.round((t.endsAt - Date.now()) / 1000));
    t.running = false; t.endsAt = null;
    await save();
    if (hasChrome) chrome.alarms.clear('pomodoro');
    render();
  }
  async function setMode(m) {
    const cycle = state.timer.cycle || 0;
    state.timer = { mode: m, running: false, endsAt: null, remaining: DUR[m] * 60, cycle };
    if (hasChrome) chrome.alarms.clear('pomodoro');
    await save(); render();
  }

  async function onTick() {
    if (!state.timer.running) return;
    const r = await finishIfDue();
    if (r.finished) {
      const d = await store.get(['pomos']);
      state.pomos = d.pomos || {};
      state.timer = r.timer;
      $('aviso').textContent = r.finishedMode === 'work' ? '¡Pomodoro terminado! Toma tu descanso.' : 'Descanso terminado. A trabajar.';
    }
    render();
  }

  // ---- envío ----
  async function enviar() {
    const msg = $('send-msg');
    const datos = payload();
    const texto = JSON.stringify(datos);
    const cfg = window.PT_CONFIG || {};
    const ajuste = (state.endpoint || '').trim();
    if (ajuste.toLowerCase() === 'demo') {
      try { await navigator.clipboard.writeText(texto); } catch (e) { /* sin portapapeles */ }
      msg.textContent = 'Modo demostración: no se envió nada. El resumen quedó copiado.';
      return;
    }
    const url = ajuste || cfg.formUrl || '';
    if (!url) { msg.textContent = 'No hay dirección de envío configurada.'; return; }
    try {
      if (/docs\.google\.com\/forms\//.test(url)) {
        // Google Forms: se envía como formulario. La respuesta es opaca (no-cors), por eso no se puede confirmar desde aquí.
        const destino = url.replace(/\/viewform.*$/, '/formResponse');
        const cuerpo = new URLSearchParams();
        Object.entries(cfg.entries || {}).forEach(([k, id]) => cuerpo.append('entry.' + id, String(datos[k])));
        await fetch(destino, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: cuerpo });
        msg.textContent = '¡Enviado! Gracias por participar.';
        return;
      }
      if (hasChrome && chrome.permissions) {
        const origin = new URL(url).origin + '/*';
        const ok = await chrome.permissions.request({ origins: [origin] });
        if (!ok) { msg.textContent = 'Sin permiso para esa dirección. No se envió nada.'; return; }
      }
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: texto });
      msg.textContent = res.ok ? '¡Enviado! Gracias por participar.' : `El servidor respondió ${res.status}. Intenta más tarde.`;
    } catch (e) {
      msg.textContent = 'No se pudo enviar. Revisa tu conexión o la dirección.';
    }
  }

  // ---- arranque ----
  async function init() {
    const d = await store.get(['timer', 'pomos', 'tasks', 'anon', 'consent', 'endpoint', 'classroom']);
    state.classroom = d.classroom || null;
    state.timer = d.timer || defaultTimer();
    state.pomos = d.pomos || {};
    state.tasks = d.tasks || [];
    state.anon = d.anon || ('P-' + uid().toUpperCase());
    state.consent = !!d.consent;
    state.endpoint = d.endpoint || '';
    await save();
    $('endpoint').value = state.endpoint;

    if (!state.consent) {
      $('consent').hidden = false;
      $('consent-ok').addEventListener('change', (e) => { $('consent-btn').disabled = !e.target.checked; });
      $('consent-btn').addEventListener('click', async () => { state.consent = true; await save(); $('consent').hidden = true; $('app').hidden = false; render(); });
    } else {
      $('app').hidden = false;
    }

    document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    $('start').addEventListener('click', () => (state.timer.running ? pause() : start()));
    $('reset').addEventListener('click', () => setMode(state.timer.mode));
    $('task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      state.tasks.push({ id: uid(), name: $('task-name').value.trim(), due: $('task-due').value, doneAt: null });
      $('task-name').value = '';
      await save(); render();
    });
    $('send').addEventListener('click', enviar);
    $('cr-read').addEventListener('click', leerClassroom);
    if (hasChrome && chrome.storage && chrome.storage.onChanged) chrome.storage.onChanged.addListener((c) => { if (c.classroom || c.crEstado) recargarClassroom(); });
    await recargarClassroom();
    $('endpoint').addEventListener('change', async (e) => { state.endpoint = e.target.value; await save(); });

    const manana = new Date(Date.now() + 86400000);
    manana.setHours(23, 59, 0, 0);
    $('task-due').value = new Date(manana.getTime() - manana.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

    await onTick();
    render();
    tick = setInterval(onTick, 1000);
  }
  init();
})();
