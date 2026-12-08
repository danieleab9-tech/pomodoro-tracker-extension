# Pomodoro Tracker (prototipo de extensión)

Extensión de Chrome/Edge (Manifest V3) hecha para el pre-proyecto de *Metodología y Práctica de la Investigación* (UdG, CUTonalá): temporizador Pomodoro 25/5/15 y registro semanal de tareas hechas, faltantes y asignadas leídas del propio Google Classroom del alumno.

Solo envía conteos con un código anónimo, nunca nombres de tareas ni calificaciones.

## Instalación rápida

1. Descarga el repositorio (botón verde **Code → Download ZIP**) y descomprímelo.
2. Abre `chrome://extensions` (en Edge: `edge://extensions`).
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.

## Instrucciones y notas

```
Pomodoro Tracker (prototipo) - cómo instalarla en Chrome o Edge

1. Descomprime esta carpeta.
2. Abre chrome://extensions (en Edge: edge://extensions).
3. Activa "Modo de desarrollador" (arriba a la derecha).
4. Pulsa "Cargar descomprimida" y elige la carpeta que contiene manifest.json.
5. Fija la extensión (ícono de rompecabezas) y ábrela.

Cómo se usa:
- "Leer mi Classroom": abre un momento (en primer plano, unos segundos) las listas Hecho, Faltante y Asignado de
  tu propio Classroom y toma SOLO el contador de "Esta semana" de cada una. Necesitas tener la
  sesión iniciada en classroom.google.com. No lee nombres de tareas, materias ni calificaciones.
- Limitación: las listas de Classroom no marcan las entregas tardías. Por eso "a tiempo" = hechas
  y "tarde" = vencidas sin entregar.
- Cuándo enviar: cada VIERNES (o fin de semana). Classroom agrupa por fecha límite dentro de la
  semana en curso, así que a inicio de semana casi todo sale en 0.
- También puedes anotar tareas a mano (opcional); si ya leíste Classroom, se usa Classroom.

Qué envía: solo conteos (Pomodoros y tareas hechas, faltantes y asignadas) con un código anónimo,
y solo cuando pulsas "Enviar mi estado". Los datos llegan a un formulario de Google Forms del
estudio (config.js) y de ahí a una hoja de Google Sheets. En "Qué se envía y ajustes" puedes
escribir demo para que no mande nada.

Si cambias de formulario: edita formUrl y los números entry en config.js.

Para probar el popup sin instalarla: desde esta carpeta ejecuta "python -m http.server 8765"
y abre http://127.0.0.1:8765/popup.html (el botón de Classroom solo funciona instalada).

```
