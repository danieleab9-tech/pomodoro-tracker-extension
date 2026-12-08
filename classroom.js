// Lector de Classroom. Lee SOLO los contadores de "Esta semana" de tres listas de tu propio Classroom.
// No lee ni guarda nombres de tareas, materias ni calificaciones.
(function (g) {
  const URLS = {
    hechas: 'https://classroom.google.com/a/turned-in/all',      // "Hecho"
    faltantes: 'https://classroom.google.com/a/missing/all',     // vencidas sin entregar
    pendientes: 'https://classroom.google.com/a/not-turned-in/all', // asignadas, aún con plazo
  };

  // Esta función se inyecta dentro de la página de Classroom: debe ser autocontenida.
  function contarEstaSemana() {
    return new Promise((resolve) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        const txt = document.body ? document.body.innerText : '';
        const cargado = /(Todas las clases|All classes)/.test(txt) &&
          /(Anteriores|Earlier|Semana pasada|Last week|Esta semana|This week)/.test(txt);
        if (cargado) {
          clearInterval(iv);
          const m = txt.match(/(?:Esta semana|This week)\s*\n\s*(\d+)/);
          resolve({ estado: 'ok', n: m ? parseInt(m[1], 10) : 0 });
        } else if (Date.now() - t0 > 20000) {
          clearInterval(iv);
          resolve({ estado: 'timeout' });
        }
      }, 400);
    });
  }

  function esperarCarga(tabId) {
    return new Promise((resolve) => {
      let hecho = false;
      const fin = () => { if (!hecho) { hecho = true; chrome.tabs.onUpdated.removeListener(oyente); resolve(); } };
      const oyente = (id, info) => { if (id === tabId && info.status === 'complete') fin(); };
      chrome.tabs.onUpdated.addListener(oyente);
      chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete') fin(); }).catch(fin);
      setTimeout(fin, 20000);
    });
  }

  // La pestaña se abre en primer plano: Classroom no dibuja sus listas en pestañas ocultas.
  async function leerUna(url) {
    const tab = await chrome.tabs.create({ url, active: true });
    try {
      await esperarCarga(tab.id);
      const t = await chrome.tabs.get(tab.id);
      if (!t.url || !t.url.startsWith('https://classroom.google.com/')) return { estado: 'login' };
      const res = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: contarEstaSemana });
      return (res && res[0] && res[0].result) || { estado: 'timeout' };
    } catch (e) {
      return { estado: 'error', detalle: String(e && e.message || e).slice(0, 120) };
    } finally {
      try { await chrome.tabs.remove(tab.id); } catch (e) { /* ya cerrada */ }
    }
  }

  // Devuelve { ok, hechas, faltantes, pendientes, detalle:{lista:estado}, motivo }
  async function leerClassroom() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) return { ok: false, motivo: 'sin-extension', detalle: {} };
    let previa = null;
    try { [previa] = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (e) { /* sin pestaña previa */ }
    const out = {}, detalle = {};
    let motivo = null;
    for (const [k, url] of Object.entries(URLS)) {
      const r = await leerUna(url);
      detalle[k] = r.estado + (r.detalle ? ' (' + r.detalle + ')' : '');
      if (r.estado === 'ok') out[k] = r.n; else if (!motivo) motivo = r.estado;
      if (r.estado === 'login') break;
    }
    if (previa && previa.id) { try { await chrome.tabs.update(previa.id, { active: true }); } catch (e) { /* cerrada */ } }
    if (motivo) return { ok: false, motivo, detalle };
    return { ok: true, hechas: out.hechas, faltantes: out.faltantes, pendientes: out.pendientes, detalle };
  }

  g.PTClassroom = { URLS, contarEstaSemana, leerClassroom };
})(typeof self !== 'undefined' ? self : window);
