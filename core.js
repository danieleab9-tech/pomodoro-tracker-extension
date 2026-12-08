// Lógica compartida entre el popup y el service worker.
// Si no existe chrome.storage (por ejemplo, al abrir popup.html como página normal para pruebas),
// se usa localStorage para que se pueda probar sin instalar la extensión.
(function (g) {
  const DUR = { work: 25, short: 5, long: 15 }; // minutos
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  const store = {
    async get(keys) {
      if (hasChrome) return chrome.storage.local.get(keys);
      const out = {};
      [].concat(keys).forEach((k) => { const v = localStorage.getItem('pt_' + k); if (v !== null) out[k] = JSON.parse(v); });
      return out;
    },
    async set(obj) {
      if (hasChrome) return chrome.storage.local.set(obj);
      Object.entries(obj).forEach(([k, v]) => localStorage.setItem('pt_' + k, JSON.stringify(v)));
    },
  };

  const hoy = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD en hora local

  function defaultTimer() { return { mode: 'work', running: false, endsAt: null, remaining: DUR.work * 60, cycle: 0 }; }

  // Si el temporizador corriendo ya venció, cierra el ciclo (cuenta el Pomodoro y pasa al siguiente modo).
  async function finishIfDue() {
    const { timer, pomos } = await store.get(['timer', 'pomos']);
    const t = timer || defaultTimer();
    if (!t.running || !t.endsAt || Date.now() < t.endsAt) return { finished: false, timer: t };
    const p = pomos || {};
    let cycle = t.cycle || 0;
    let next;
    if (t.mode === 'work') {
      p[hoy()] = (p[hoy()] || 0) + 1;
      cycle += 1;
      next = cycle % 4 === 0 ? 'long' : 'short';
    } else {
      next = 'work';
    }
    const nt = { mode: next, running: false, endsAt: null, remaining: DUR[next] * 60, cycle };
    await store.set({ timer: nt, pomos: p });
    return { finished: true, finishedMode: t.mode, timer: nt };
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  function etiquetaSemana(d = new Date()) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dia = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dia);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    const w = Math.ceil(((t - y0) / 86400000 + 1) / 7);
    return `${t.getUTCFullYear()}-S${pad2(w)}`;
  }

  g.PT = { DUR, store, hoy, defaultTimer, finishIfDue, etiquetaSemana };
})(typeof self !== 'undefined' ? self : window);
