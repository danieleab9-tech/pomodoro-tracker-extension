importScripts('core.js', 'classroom.js');

const NOMBRE = { work: 'Pomodoro terminado. ¡Toma un descanso!', short: 'Descanso terminado. Vuelve al trabajo.', long: 'Pausa larga terminada. Vuelve al trabajo.' };

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'pomodoro') return;
  const r = await PT.finishIfDue();
  if (r.finished) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'Pomodoro Tracker',
      message: NOMBRE[r.finishedMode] || 'Ciclo terminado.',
    });
  }
});

// Lectura de Classroom: se hace aquí (no en el popup) porque el popup se cierra al cambiar de pestaña.
let leyendo = false;
async function leerYGuardar() {
  const r = await PTClassroom.leerClassroom();
  const estado = Object.assign({ ts: Date.now() }, r);
  const datos = { crEstado: estado };
  if (r.ok) datos.classroom = { semana: PT.etiquetaSemana(), fecha: new Date().toISOString(), hechas: r.hechas, faltantes: r.faltantes, pendientes: r.pendientes };
  await PT.store.set(datos);
  return estado;
}
chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (!msg || msg.type !== 'leer-classroom') return;
  if (leyendo) { responder({ ok: false, motivo: 'ocupado', detalle: {} }); return; }
  leyendo = true;
  PT.store.set({ crEstado: { ts: Date.now(), leyendo: true } })
    .then(leerYGuardar)
    .then(responder, (e) => responder({ ok: false, motivo: 'error', detalle: { fondo: String(e).slice(0, 120) } }))
    .finally(() => { leyendo = false; });
  return true;
});
