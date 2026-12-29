/* ═══════════════════════════════════════════════════════
   script.js — Carta Romántica Digital (v3 — Email completo)
   Tracking: intentos de la ranita, preguntas sí/no, elige opción,
   porcentaje, flujo completo
═══════════════════════════════════════════════════════ */

'use strict';

/* ═══════════════════════════════════════
   CONFIGURACIÓN — EDITA AQUÍ
═══════════════════════════════════════ */
const CONFIG = {
  SKIP_PIN: '2603',

  EMAILJS_SERVICE_ID:  'service_60wzk5j',   // ← tu service ID
  EMAILJS_TEMPLATE_ID: 'template_50p5kvb',  // ← tu template ID
  EMAILJS_PUBLIC_KEY:  'lQgzaPl2y_KEiVQaB',  // ← tu public key
  YOUTUBE_IDS: [
  'uEcKk2U_U7A',
  'Q4Js9OEODHM',
  'sXR93C_bSVk',
  'J_8xCOSekog',
  '-7a49quIQQc',
  '',
  '',
  '',
  '',
  ''
],

  MP3_FILES: [
    'music/cancion1.mp3',
    'music/cancion2.mp3',
    'music/cancion3.mp3',
    'music/cancion4.mp3',
    'music/cancion5.mp3',
    'music/cancion6.mp3',
    'music/cancion7.mp3',
    'music/cancion8.mp3',
    'music/cancion9.mp3',
    'music/cancion10.mp3'
  ],

  SONG_NAMES: [
    'Nuestra canción 1',
    'Nuestra canción 2',
    'Nuestra canción 3',
    'Nuestra canción 4',
    'Nuestra canción 5',
    'Nuestra canción 6',
    'Nuestra canción 7',
    'Nuestra canción 8',
    'Nuestra canción 9',
    'Nuestra canción 10'
  ]
};

/* ═══════════════════════════════════════
   DATOS — PREGUNTAS SÍ/NO
═══════════════════════════════════════ */
const preguntas = [
  { pregunta: "¿Natito te ve en un futuro? ", respuestaCorrecta: "si" },
  { pregunta: "¿Natito comería un plato enorme de verduras con arroz? ", respuestaCorrecta: "si" },
  { pregunta: "¿Natito te incluiría en la mayoria de sus planes? 📆", respuestaCorrecta: "si" },
  { pregunta: "¿Natito prefiere juegos de estrategia antes que shooters¿? 🎧", respuestaCorrecta: "no" },
  { pregunta: "¿Natito te compraria medicamentos si enfermas¿ 💊", respuestaCorrecta: "si" },
  { pregunta: "¿Natito puede ver una serie sin distraerse? ", respuestaCorrecta: "no" },
  { pregunta: "¿Natito le cuesta decir lo que siente? 🥺", respuestaCorrecta: "si" },
  { pregunta: "¿Natito haria lo posible por verte aun que sea un ratito? 📺", respuestaCorrecta: "si" },
  { pregunta: "¿Natito te cocinaria siempre? ", respuestaCorrecta: "si" },
  { pregunta: "¿Natito daría la vida por ti? ", respuestaCorrecta: "si" }
];


/* ═══════════════════════════════════════
   MINI HISTORIA — LÍNEAS
═══════════════════════════════════════ */
const storyLines = [
  "Si llegaste hasta aquí…",
  "Significa que me amas muxo… 🥺",
  "Pero aún falta lo más importante…",
  "Una última cosa para ti… 💌"
];

/* ═══════════════════════════════════════
   ESTADO GLOBAL
═══════════════════════════════════════ */
const state = {
  currentSong: 0,
  isPlaying: false,
  musicExpanded: true,

  // ── DATOS PARA EL EMAIL ──
  answers: {
    intentosCandado: 0,     // cuántas veces se equivocó en el juego de la ranita
    detalleSiNo: [],        // ['si','no','si',...] — respuesta dada en cada pregunta
    porcentajeSiNo: 0,      // resultado final del juego sí/no
    detalleElige: [],       // [{pregunta, respuesta, correcto}] por cada pregunta
    flujoCompleto: false    // true cuando llega a la carta final
  },

  // Sí/No
  qIndex: 0,
  qCorrectas: 0,

  // Elige opción
  chooseIndex: 0,

  // Cartas ocultas
  cardsFlipped: 0,

  // Rompecabezas
  puzzlePieces: [],
  puzzleSelected: null,
  puzzleSolved: false,

  // Mini historia
  storyIndex: 0
};

// Referencias compartidas: el editor modifica el mismo estado que usa la página.
window.CONFIG = CONFIG;
window.state = state;
window.preguntas = preguntas;
window.storyLines = storyLines;

/* ═══════════════════════════════════════
   INICIALIZACIÓN
═══════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  if (typeof emailjs !== 'undefined') {
    emailjs.init({ publicKey: CONFIG.EMAILJS_PUBLIC_KEY });
  }

  createParticles();
  updatePlaylistNames();
  initSiNoQuestions();
});

/* ═══════════════════════════════════════
   NAVEGACIÓN ENTRE PANTALLAS
═══════════════════════════════════════ */
function showScreen(id) {
  if (!document.getElementById(id)) return;
  clearTimeout(envelopeTimer);
  ranita.cancel();
  const envelope = document.getElementById('welcome-envelope');
  envelope.classList.remove('opening');
  document.querySelector('.welcome-btn-secondary').disabled = false;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(id);
  if (target) {
    target.classList.add('active');
    target.scrollTop=0;
    window.scrollTo(0, 0);
    window.Rincon?.stage(id);
    if (id === 'lock-screen') ranita.start();
  }
}

window.goToPhase = function(screenId) {
  if (screenId === 'story-screen') initStory();
  if (screenId === 'memory-screen' && typeof initMemoryGame === 'function') initMemoryGame();
  if (screenId === 'sort-screen'   && typeof initSortGame    === 'function') initSortGame();
  if (screenId === 'equiz-screen'  && typeof initEmotionalQuiz === 'function') initEmotionalQuiz();
  if (screenId === 'puzzle-screen') initPuzzle();
  showScreen(screenId);
};

/* ═══════════════════════════════════════
   PARTÍCULAS FLOTANTES
═══════════════════════════════════════ */
function createParticles() {
  const container = document.getElementById('particles-container');
  if (!container) return;
  const emojis = ['❤️','💕','💖','💗','💓','🌸','✨','💝','🌹','💞'];
  const count = window.innerWidth < 600 ? 8 : 14;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'heart-particle';
    p.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    p.style.left = Math.random() * 100 + '%';
    p.style.fontSize = (0.6 + Math.random() * 1.2) + 'rem';
    p.style.animationDuration = (10 + Math.random() * 16) + 's';
    p.style.animationDelay = (Math.random() * 14) + 's';
    container.appendChild(p);
  }
}

/* ═══════════════════════════════════════
   PANTALLA 0: SOBRE DE BIENVENIDA
═══════════════════════════════════════ */
let envelopeTimer;
function openEnvelope() {
  const envelope = document.getElementById('welcome-envelope');
  if (!document.getElementById('welcome-screen').classList.contains('active') ||
      envelope.classList.contains('opening')) return;
  window._editorPreview = false;
  envelope.classList.add('opening');
  document.querySelector('.welcome-btn-secondary').disabled = true;
  const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
  envelopeTimer = setTimeout(() => {
    showScreen('lock-screen');
  }, delay);
}

/* ═══════════════════════════════════════
   PANTALLA 1: LA RANITA ENAMORADA
═══════════════════════════════════════ */
const ranita = (() => {
  const river = document.querySelector('.frog-river');
  const frog = document.getElementById('frog-position');
  const title = document.getElementById('frog-question');
  const options = document.getElementById('frog-options');
  const hint = document.getElementById('frog-hint');
  const clue = document.getElementById('frog-clue');
  const status = document.getElementById('frog-status');
  // Cuatro hojas y la orilla. Las coordenadas usan el viewBox del río.
  const stops = [[57,170],[146,147],[198,92],[274,129],[303,58]];
  let rounds = [
    { pregunta:'¿Qué día empezamos a pololear?', opciones:['24 de marzo','26 de marzo','28 de marzo'], correcta:1,
      pista:'Fue a las siete de la tarde. El día termina en seis.' },
    { pregunta:'¿Qué tomamos cuando te fui a buscar al preu?', opciones:['Un cafecito','Un juguito','Un tecito'], correcta:0,
      pista:'Con leche o sin leche, el olor me recuerda a esa salida contigo.' },
    { pregunta:'¿Qué comimos ese día de noviembre que te dije «te quiero»?', opciones:['Sushi','Completos','Pizza'], correcta:2,
      pista:'Había un vientito helado y algo rico para compartir en triángulos.' },
    { pregunta:'¿Dónde nos dijimos «te amo» con los ojitos llorosos?', opciones:['En el cine','En la playita','En la plaza'], correcta:1,
      pista:'Había arena y se escuchaban las olas.' }
  ];
  let step = 0, jumping = false, frame, timer;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function valid(value) {
    const text = s => typeof s === 'string' && s.trim();
    return Array.isArray(value) && value.length === stops.length - 1 && value.every(q =>
      text(q?.pregunta) && text(q.pista) && Array.isArray(q.opciones) && q.opciones.length === 3 &&
      q.opciones.every(text) && Number.isInteger(q.correcta) && q.correcta >= 0 && q.correcta < 3);
  }
  function place(x, y) {
    frog.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
  }
  function cancel() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    jumping = false;
  }
  function render() {
    const q = rounds[step];
    jumping = false;
    river.classList.remove('frog-arrived');
    place(...stops[step]);
    document.getElementById('frog-count').textContent = (step + 1) + ' de ' + rounds.length;
    document.querySelectorAll('.frog-track i').forEach((bar,i) => bar.classList.toggle('filled', i <= step));
    title.textContent = q.pregunta;
    options.replaceChildren(...q.opciones.map((answer,i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = answer;
      btn.onclick = () => choose(btn, i);
      return btn;
    }));
    status.textContent = '';
    clue.hidden = true;
    clue.textContent = q.pista;
    hint.setAttribute('aria-expanded','false');
    hint.querySelector('span').textContent = 'Dame una pista';
    hint.disabled = false;
    title.focus({preventScroll:true});
  }
  function start() {
    cancel();
    step = 0;
    state.answers.intentosCandado = 0;
    render();
  }
  function jump() {
    const [x,y] = stops[step], [toX,toY] = stops[step+1];
    const last = step === rounds.length-1;
    const startTime = performance.now(), duration = reduced() ? 0 : 540;
    function move(now) {
      const t = duration ? Math.min(1,Math.max(0,(now-startTime)/duration)) : 1;
      const height = last ? 21 : 36;
      place(x+(toX-x)*t, y+(toY-y)*t - 4*height*t*(1-t));
      if (last && t > .55) river.classList.add('frog-arrived');
      if (t < 1) { frame = requestAnimationFrame(move); return; }
      timer = setTimeout(() => {
        if (!last) {
          step++;
          render();
          if (river.getBoundingClientRect().top < 0) river.scrollIntoView({block:'start'});
          return;
        }
        showScreen('questions-screen');
        reiniciarSiNo();
      }, last ? 950 : 180);
    }
    frame = requestAnimationFrame(move);
  }
  function choose(btn, index) {
    if (jumping || btn.disabled || !options.contains(btn)) return;
    if (index !== rounds[step].correcta) {
      state.answers.intentosCandado++;
      btn.classList.add('miss');
      btn.disabled = true;
      status.textContent = clue.hidden ? 'Casi, mi amor. Prueba otra vez.' : '';
      options.querySelector('button:enabled').focus({preventScroll:true});
      return;
    }
    jumping = true;
    btn.classList.add('hit');
    for (const button of options.children) button.disabled = true;
    hint.disabled = true;
    clue.hidden = true;
    hint.setAttribute('aria-expanded','false');
    hint.querySelector('span').textContent = 'Dame una pista';
    status.textContent = step === rounds.length-1 ? '¡Llegamos, mi amor! ♡' : '¡Eso, mi amor!';
    jump();
  }
  hint.onclick = () => {
    clue.hidden = !clue.hidden;
    hint.setAttribute('aria-expanded', String(!clue.hidden));
    hint.querySelector('span').textContent = clue.hidden ? 'Dame una pista' : 'Ocultar pista';
    status.textContent = '';
    if (!clue.hidden) clue.scrollIntoView({block:'nearest',behavior:'instant'});
  };
  document.getElementById('frog-back').onclick = () => {
    showScreen('welcome-screen');
    document.getElementById('welcome-envelope').focus({preventScroll:true});
  };
  return {
    start, cancel, valid,
    get rounds() { return rounds; },
    update(value) {
      if (!valid(value) || JSON.stringify(value) === JSON.stringify(rounds)) return;
      rounds = value;
      if (document.getElementById('lock-screen').classList.contains('active')) {
        cancel();
        render();
      }
    }
  };
})();

/* ═══════════════════════════════════════
   PANTALLA 2: PREGUNTAS SÍ / NO
   Tracking: guarda cada respuesta + porcentaje final
═══════════════════════════════════════ */
function initSiNoQuestions() {
  state.qIndex             = 0;
  state.qCorrectas         = 0;
  state.answers.detalleSiNo = [];
}

function renderSiNoQuestion() {
  state.questionBusy = false;
  const __pqs__ = window.__PREGUNTAS_EDITABLES__ || window.preguntas || preguntas;
  const q = __pqs__[state.qIndex];
  if (!q) return;

  const textEl    = document.getElementById('q-sinno-text');
  const counterEl = document.getElementById('q-counter');
  const barEl     = document.getElementById('q-progress-bar');
  const card      = document.getElementById('q-sinno');

  if (textEl)    textEl.textContent    = q.pregunta;
  if (counterEl) counterEl.textContent = `${state.qIndex + 1} / ${(__pqs__ || preguntas).length}`;
  if (barEl)     barEl.style.width     = ((state.qIndex / (__pqs__ || preguntas).length) * 100) + '%';

  if (card) {
    card.style.opacity   = '0';
    card.style.transform = 'translateY(20px) scale(.97)';
    requestAnimationFrame(() => {
      setTimeout(() => {
        card.style.transition = 'opacity .35s ease, transform .35s ease';
        card.style.opacity    = '1';
        card.style.transform  = 'translateY(0) scale(1)';
      }, 40);
    });
  }
}

function responderSiNo(resp) {
  if (state.questionBusy) return;
  state.questionBusy = true;
  const __pqs__ = window.__PREGUNTAS_EDITABLES__ || window.preguntas || preguntas;
  const q = __pqs__[state.qIndex];
  if (!q) return;

  // ── TRACKING: guardar respuesta dada ──
  state.answers.detalleSiNo.push(resp);

  if (resp === q.respuestaCorrecta) state.qCorrectas++;
  state.qIndex++;

  const __pqsLen__ = (window.__PREGUNTAS_EDITABLES__ || window.preguntas || preguntas).length;
  if (state.qIndex < __pqsLen__) {
    const card = document.getElementById('q-sinno');
    if (card) {
      card.style.transition = 'opacity .25s ease, transform .25s ease';
      card.style.opacity    = '0';
      card.style.transform  = 'translateY(-20px) scale(.97)';
    }
    setTimeout(renderSiNoQuestion, 300);
  } else {
    mostrarResultado();
  }
}

function mostrarResultado() {
  const sinnoCard     = document.getElementById('q-sinno');
  const resultadoCard = document.getElementById('q-resultado');

  if (sinnoCard)     sinnoCard.style.display = 'none';
  if (resultadoCard) {
    resultadoCard.style.display = 'block';
    requestAnimationFrame(() => resultadoCard.classList.add('active'));
  }

  const __pqsMR__ = window.__PREGUNTAS_EDITABLES__ || window.preguntas || preguntas;
  const porcentaje = Math.round((state.qCorrectas / __pqsMR__.length) * 100);

  // ── TRACKING: guardar porcentaje ──
  state.answers.porcentajeSiNo = porcentaje;

  const textoEl = document.getElementById('q-resultado-texto');
  const fillEl  = document.getElementById('percent-bar-fill');
  const numEl   = document.getElementById('percent-num');
  const btnWrap = document.getElementById('q-resultado-btn-wrap');

  if (textoEl) textoEl.textContent = `Acertaste un: ${porcentaje}% 💖`;

  const color = porcentaje >= 70 ? '#27ae60' : porcentaje >= 50 ? '#f1c40f' : '#e63166';

  if (fillEl) {
    fillEl.style.background = color;
    fillEl.style.width = '0%';
    setTimeout(() => {
      fillEl.style.transition = 'width 1.2s cubic-bezier(.22,.61,.36,1)';
      fillEl.style.width = porcentaje + '%';
    }, 200);
  }

  if (numEl) animatePercent(numEl, porcentaje);

  if (btnWrap) {
    if (porcentaje >= 70) {
      btnWrap.innerHTML = `<button class="btn-romantic" onclick="goToPhase('memory-screen');">
        <i class="fa-solid fa-gamepad me-2"></i>Siguiente: ¡Adivina! 🎯
      </button>`;
    } else {
      btnWrap.innerHTML = `<button class="btn-romantic" onclick="reiniciarSiNo()">
        <i class="fa-solid fa-rotate-left me-2"></i>Reintentar
      </button>`;
    }
  }
}

function animatePercent(el, target) {
  let current = 0;
  const step  = Math.ceil(target / 60);
  const interval = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current + '%';
    if (current >= target) clearInterval(interval);
  }, 20);
}

function reiniciarSiNo() {
  state.qIndex             = 0;
  state.qCorrectas         = 0;
  state.answers.detalleSiNo = [];

  const sinnoCard     = document.getElementById('q-sinno');
  const resultadoCard = document.getElementById('q-resultado');

  if (resultadoCard) { resultadoCard.classList.remove('active'); resultadoCard.style.display = 'none'; }
  if (sinnoCard)     { sinnoCard.style.display = 'block'; sinnoCard.style.opacity = '1'; sinnoCard.style.transform = 'none'; }

  const barEl = document.getElementById('q-progress-bar');
  if (barEl) barEl.style.width = '0%';

  renderSiNoQuestion();
}



/* ═══════════════════════════════════════
   PANTALLA 4: CARTAS OCULTAS
═══════════════════════════════════════ */
function flipCard(index) {
  const card = document.getElementById('fc' + index);
  if (!card || card.classList.contains('flipped')) return;

  card.classList.add('flipped');
  state.cardsFlipped++;

  const progressEl = document.getElementById('cards-progress-txt');
  if (progressEl) progressEl.textContent = `${state.cardsFlipped} / 5 reveladas`;

  if (state.cardsFlipped === 5) {
    setTimeout(() => {
      const unlockWrap = document.getElementById('cards-unlock-wrap');
      if (unlockWrap) { unlockWrap.style.display = 'block'; unlockWrap.style.animation = 'fadeInUp .5s ease forwards'; }
    }, 600);
  }
}

/* ═══════════════════════════════════════
   SALTAR QUIZ — ir directo a la carta
═══════════════════════════════════════ */
/* ═══════════════════════════════════════
   SALTAR QUIZ CON CLAVE SECRETA
═══════════════════════════════════════ */
window.skipToLetter = function() {
  window._editorPreview = false;
  const dialog = document.getElementById('skip-pin-dialog');
  const input = document.getElementById('skip-pin-input');
  input.value = '';
  input.removeAttribute('aria-invalid');
  document.getElementById('skip-pin-error').textContent = '';
  if (!dialog.open) dialog.showModal();
  input.focus();
};
window.submitSkipPin = function(event) {
  event.preventDefault();
  const input = document.getElementById('skip-pin-input');
  const error = document.getElementById('skip-pin-error');
  if (input.value !== CONFIG.SKIP_PIN) {
    error.textContent = 'Esa no es la clave, mi amor. Inténtalo de nuevo 💕';
    input.setAttribute('aria-invalid', 'true');
    input.select();
    return;
  }
  document.getElementById('skip-pin-dialog').close();
  state.answers.flujoCompleto = false;
  showScreen('final-letter-screen');
  animateFinalLetter();
  showMusicControls();
  setTimeout(playRandomSong, 800);
};
/* ═══════════════════════════════════════
   PANTALLA 5: ROMPECABEZAS
═══════════════════════════════════════ */
function initPuzzle() {
  const grid = document.getElementById('puzzle-grid');
  if (!grid) return;

  const size  = 5;
  state.puzzlePieces   = Array.from({ length: size * size }, (_, i) => i);
  do { shuffleArray(state.puzzlePieces); }
  while (state.puzzlePieces.every((value, i) => value === i));
  state.puzzleSelected = null;
  state.puzzleSolved   = false;
  state.puzzleSize     = size;
  document.getElementById('puzzle-unlock-wrap').style.display = 'none';
  const msg=document.getElementById('puzzle-msg');
  msg.textContent = ''; msg.classList.remove('puzzle-msg-show');
  const guide=document.getElementById('rc-guide');
  const preview=document.getElementById('rc-preview');
  const hint=document.getElementById('rc-hint');
  guide.hidden=true;grid.hidden=false;
  hint.disabled=false;preview.textContent='Ver foto';
  guide.onload=()=>{
    grid.style.aspectRatio=guide.naturalWidth+'/'+guide.naturalHeight;
    grid.style.maxWidth=guide.style.maxWidth=Math.min(445,480*guide.naturalWidth/guide.naturalHeight)+'px';
  };
  guide.onerror=()=>{
    if(guide.getAttribute('src')!=='img/enamoradito.jpg'){
      window._puzzleImageUrl='img/enamoradito.jpg';
      guide.src=window._puzzleImageUrl;
      renderPuzzle(size);
    }
  };
  guide.src=window._puzzleImageUrl || 'img/enamoradito.jpg';
  preview.onclick=()=>{
    guide.hidden=!guide.hidden;grid.hidden=!guide.hidden;
    preview.textContent=guide.hidden?'Ver foto':'Volver al juego';
    hint.disabled=!guide.hidden||state.puzzleSolved;
  };
  hint.onclick=()=>{
    const i=state.puzzlePieces.findIndex((v,k)=>v!==k);
    if(i<0)return;
    state.puzzleSelected=state.puzzlePieces.indexOf(i);
    handlePuzzleClick(i);
  };
  renderPuzzle(size);
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function renderPuzzle(size) {
  const grid = document.getElementById('puzzle-grid');
  if (!grid) return;

  grid.replaceChildren();
  grid.style.gridTemplateRows='repeat('+size+', minmax(0, 1fr))';
  const correct = state.puzzlePieces.filter((value,i)=>value===i).length;
  document.getElementById('rc-count').textContent=correct+' / '+(size*size)+' bien';

  state.puzzlePieces.forEach((pieceIndex, position) => {
    const cell = document.createElement('button');
    cell.type='button';
    cell.className = 'puzzle-cell'+(position===pieceIndex?' rc-correct':'');
    cell.setAttribute('aria-label','Pieza '+(position+1)+(position===pieceIndex?', en su lugar':''));
    cell.setAttribute('aria-pressed','false');
    cell.dataset.position = position;

    const row    = Math.floor(pieceIndex / size);
    const col    = pieceIndex % size;
    const bgPosX = size === 1 ? 0 : (col / (size - 1)) * 100;
    const bgPosY = size === 1 ? 0 : (row / (size - 1)) * 100;

    cell.style.aspectRatio='auto';
    cell.style.height='100%';
   cell.style.backgroundImage = `url(${JSON.stringify(window._puzzleImageUrl || 'img/enamoradito.jpg')})`;
   cell.style.backgroundSize      = `${size * 100}% ${size * 100}%`;
   cell.style.backgroundRepeat    = 'no-repeat';
   cell.style.backgroundPositionX = `${bgPosX}%`;
   cell.style.backgroundPositionY = `${bgPosY}%`;

    cell.onclick = () => handlePuzzleClick(position);
    grid.appendChild(cell);
  });
}

function handlePuzzleClick(position) {
  if (state.puzzleSolved) return;
  const cells = document.querySelectorAll('.puzzle-cell');

  if (state.puzzleSelected === null) {
    state.puzzleSelected = position;
    cells[position].classList.add('puzzle-selected');
    cells[position].setAttribute('aria-pressed','true');
  } else {
    if (state.puzzleSelected === position) {
      cells[position].classList.remove('puzzle-selected');
      cells[position].setAttribute('aria-pressed','false');
      state.puzzleSelected = null;
      return;
    }
    cells[state.puzzleSelected].classList.remove('puzzle-selected');
    const tmp = state.puzzlePieces[state.puzzleSelected];
    state.puzzlePieces[state.puzzleSelected] = state.puzzlePieces[position];
    state.puzzlePieces[position] = tmp;
    state.puzzleSelected = null;
    renderPuzzle(state.puzzleSize || 5);
    checkPuzzleSolved();
  }
}

function checkPuzzleSolved() {
  if (!state.puzzlePieces.every((p, i) => p === i)) return;

  state.puzzleSolved = true;
  document.querySelectorAll('.puzzle-cell').forEach(c => c.classList.add('puzzle-solved'));

  const msgEl = document.getElementById('puzzle-msg');
  if (msgEl) { msgEl.textContent = 'Si llegaste hasta aquí significa que me amas muxo :3 💖'; msgEl.classList.add('puzzle-msg-show'); }

  const unlockWrap = document.getElementById('puzzle-unlock-wrap');
  document.getElementById('rc-hint').disabled=true;
  unlockWrap.style.display = 'block';
  requestAnimationFrame(()=>unlockWrap.scrollIntoView({block:'nearest'}));
}

/* ═══════════════════════════════════════
   PANTALLA 6: MINI HISTORIA
═══════════════════════════════════════ */
function initStory() {
  state.storyIndex = 0;
  renderStoryLine();
}

function renderStoryLine() {
  const lineEl = document.getElementById('story-line');
  const btnEl  = document.getElementById('story-btn');
  if (!lineEl) return;

  const __sl__ = window.__STORY_LINES_EDITABLES__ || window.storyLines || storyLines;
  const line = __sl__[state.storyIndex];
  lineEl.style.opacity   = '0';
  lineEl.style.transform = 'translateY(10px)';

  setTimeout(() => {
    lineEl.textContent      = line;
    lineEl.style.transition = 'opacity .5s ease, transform .5s ease';
    lineEl.style.opacity    = '1';
    lineEl.style.transform  = 'none';
  }, 100);

  const isLast = state.storyIndex >= __sl__.length - 1;
  if (btnEl) {
    btnEl.innerHTML = isLast
      ? 'Ver la carta final 💌 <i class="fa-solid fa-arrow-right ms-1"></i>'
      : 'Continuar <i class="fa-solid fa-arrow-right ms-1"></i>';
  }
}

function nextStoryLine() {
  state.storyIndex++;
  const __slLen__ = (window.__STORY_LINES_EDITABLES__ || window.storyLines || storyLines).length;
  if (state.storyIndex < __slLen__) {
    renderStoryLine();
  } else {
    showScreen('final-letter-screen');
    animateFinalLetter();
    showMusicControls();
    setTimeout(playRandomSong, 800);

    // ── TRACKING: flujo completo → enviar email ──
    state.answers.flujoCompleto = true;
    sendAnswersByEmail();
  }
}

/* ═══════════════════════════════════════
   PANTALLA 7: CARTA FINAL
═══════════════════════════════════════ */
function animateFinalLetter() {
  const card = document.getElementById('final-letter-card');
  if (!card) return;
  card.style.opacity   = '0';
  card.style.transform = 'translateY(40px) scale(.95)';
  setTimeout(() => {
    card.style.transition = 'opacity .8s ease, transform .8s cubic-bezier(.22,.61,.36,1)';
    card.style.opacity    = '1';
    card.style.transform  = 'none';
  }, 150);
  launchConfetti();
}

function goToMainLetter() {
  showScreen('letter-screen');
  window.Rincon.show('inicio');
}

function goToLetter() {
  showScreen('letter-screen');
  window.Rincon.show('carta');
}

/* ═══════════════════════════════════════
   EMAILJS — ENVIAR TODAS LAS RESPUESTAS
   ─────────────────────────────────────
   Variables para tu template en emailjs.com:
     {{intentos_candado}}   → intentos fallidos en el juego de la ranita
     {{porcentaje_sinno}}   → porcentaje del juego sí/no
     {{detalle_sinno}}      → respuesta por pregunta sí/no
     {{detalle_elige}}      → respuestas del juego elige opción
     {{flujo_completo}}     → si llegó al final o no
     {{fecha_hora}}         → fecha y hora (hora Chile)
═══════════════════════════════════════ */
function sendAnswersByEmail() {
  if (window._editorPreview) return;
  if (typeof emailjs === 'undefined') return;
  // Solo enviar email para snupi
  if ((window._currentUsername || '') !== 'snupi') return;

  // ── Intentos de la ranita ──
  const intentos    = state.answers.intentosCandado;
  const intentosTxt = intentos === 0
    ? '¡Cuatro saltos sin equivocarse! 🐸'
    : `Se equivocó ${intentos} ${intentos === 1 ? 'vez' : 'veces'} antes de llegar a la carta 🐸`;

  // ── Detalle preguntas sí/no ──
  const detalleRespuestas = state.answers.detalleSiNo.length > 0
    ? state.answers.detalleSiNo
        .map((respDada, i) => {
          const q      = (window.__PREGUNTAS_EDITABLES__ || window.preguntas || preguntas)[i];
          const acerto = respDada === q.respuestaCorrecta ? '✅' : '❌';
          return `${acerto} ${q.pregunta}\n   Respondió: ${respDada.toUpperCase()} | Correcta: ${q.respuestaCorrecta.toUpperCase()}`;
        })
        .join('\n\n')
    : 'No completó las preguntas';

  // ── Detalle elige la opción ──
  const detalleElige = state.answers.detalleElige.length > 0
    ? state.answers.detalleElige
        .map(r => {
          const icono = r.correcto ? '✅' : '❌';
          return `${icono} ${r.pregunta}\n   Eligió: "${r.respuesta}"`;
        })
        .join('\n\n')
    : 'No llegó a esta sección';

  const params = {
    intentos_candado: intentosTxt,
    porcentaje_sinno: state.answers.porcentajeSiNo + '%',
    detalle_sinno:    detalleRespuestas,
    detalle_elige:    detalleElige,
    flujo_completo:   state.answers.flujoCompleto
                        ? '🎉 ¡Completó todo el flujo!'
                        : '⏳ No llegó al final todavía',
    fecha_hora:       new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' })
  };

  emailjs.send(
    CONFIG.EMAILJS_SERVICE_ID,
    CONFIG.EMAILJS_TEMPLATE_ID,
    params
  ).then(() => {
    showToast('💌 Respuestas enviadas con amor');
  }).catch(err => {
    console.warn('EmailJS error:', err);
  });
}

/* ═══════════════════════════════════════
   CONFETTI
═══════════════════════════════════════ */
function launchConfetti() {
  const area = document.getElementById('confetti-area');
  if (!area) return;

  const colors = ['#ff85a1','#ffb3c6','#ffd6e7','#e63166','#c9184a','#fce4ec','#fff'];
  for (let i = 0; i < 40; i++) {
    const c = document.createElement('div');
    c.className = 'confetti-piece';
    c.style.left              = (Math.random() * 100) + '%';
    c.style.top               = (Math.random() * 40) + '%';
    c.style.background        = colors[Math.floor(Math.random() * colors.length)];
    c.style.width             = (6 + Math.random() * 8) + 'px';
    c.style.height            = (6 + Math.random() * 8) + 'px';
    c.style.borderRadius      = Math.random() > .5 ? '50%' : '2px';
    c.style.animationDuration = (1 + Math.random() * 1.5) + 's';
    c.style.animationDelay    = (Math.random() * .8) + 's';
    area.appendChild(c);
  }
  setTimeout(() => { if (area) area.innerHTML = ''; }, 3500);
}

/* ═══════════════════════════════════════
   SCROLL REVEAL
═══════════════════════════════════════ */
function initScrollReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target); } });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}

/* ═══════════════════════════════════════
   REPRODUCTOR DE MÚSICA
═══════════════════════════════════════ */
function updatePlaylistNames() {
  document.querySelectorAll('.playlist-item').forEach((item, i) => {
    item.textContent=CONFIG.SONG_NAMES[i]||'Canción '+(i+1);
    item.setAttribute('role','button');item.tabIndex=0;
    item.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.click();}};
  });
  showPlayingSong();
}

function showPlayingSong(){
  const items=document.querySelectorAll('.playlist-item');
  items.forEach((item,i)=>{
    item.classList.toggle('active',i===state.currentSong);
    item.setAttribute('aria-current',String(i===state.currentSong));
  });
  const current=items[state.currentSong];
  const label=document.getElementById('music-title-txt');
  if(label&&current){label.textContent=current.textContent;label.title=current.textContent;}
  const list=document.getElementById('music-playlist');
  if(list&&current&&list.clientHeight)list.scrollTop=current.offsetTop-(list.clientHeight-current.offsetHeight)/2;
}

function showMusicControls() {
  const player   = document.getElementById('music-player');
  const floatBtn = document.getElementById('music-float-btn');
  if (player)   player.style.display   = 'block';
  if (floatBtn) floatBtn.style.display = 'none';
}

function openMusicPlayer() {
  const player   = document.getElementById('music-player');
  const floatBtn = document.getElementById('music-float-btn');
  if (player)   player.style.display   = 'block';
  if (floatBtn) floatBtn.style.display = 'none';
}

function toggleMusicExpand() {
  const body    = document.getElementById('music-body');
  const chevron = document.getElementById('music-chevron');
  if (!body) return;
  state.musicExpanded = !state.musicExpanded;
  body.classList.toggle('collapsed', !state.musicExpanded);
  if (chevron) chevron.classList.toggle('rotated', !state.musicExpanded);
  for(const id of ['music-summary','music-chevron'])document.getElementById(id).setAttribute('aria-expanded',String(state.musicExpanded));
  if(state.musicExpanded)showPlayingSong();
}

function playSong(index) {
  const ids  = CONFIG.YOUTUBE_IDS;
  const mp3s = CONFIG.MP3_FILES || [];
  if (index < 0 || index >= ids.length) return;

  state.currentSong = index;
  state.isPlaying   = true;

  showPlayingSong();

  const mp3path = mp3s[index] || '';
  const wrapper = document.getElementById('yt-wrapper');
  const iframe  = document.getElementById('yt-iframe');
  const audioEl = document.getElementById('mp3-player');

  if (mp3path) {
    if (wrapper) wrapper.style.display = 'none';
    if (iframe)  iframe.src = '';
    if (audioEl) {
      if(audioEl.getAttribute('src')!==mp3path) audioEl.src=mp3path;
      audioEl.style.display='block';
      audioEl.play().catch(()=>{if(audioEl.paused)syncAudioIcon(false);});
    }
  } else {
    if (audioEl) { audioEl.pause(); audioEl.style.display = 'none'; }
    if (wrapper && iframe) { wrapper.style.display = 'block'; iframe.src = `https://www.youtube.com/embed/${ids[index]}?autoplay=1&enablejsapi=1`; }
  }

  syncAudioIcon(true);
}

function togglePlay() {
  const audioEl = document.getElementById('mp3-player');
  if (!state.isPlaying) {
    playSong(state.currentSong);
  } else {
    if (audioEl && !audioEl.paused) audioEl.pause();
    const iframe  = document.getElementById('yt-iframe');
    const wrapper = document.getElementById('yt-wrapper');
    if (iframe)  iframe.src = '';
    if (wrapper) wrapper.style.display = 'none';
    syncAudioIcon(false);
  }
}

function nextSong() { playSong((state.currentSong + 1) % CONFIG.YOUTUBE_IDS.length); }
function prevSong() { playSong((state.currentSong - 1 + CONFIG.YOUTUBE_IDS.length) % CONFIG.YOUTUBE_IDS.length); }
function playRandomSong() { setTimeout(() => playSong(Math.floor(Math.random() * CONFIG.YOUTUBE_IDS.length)), 800); }

function syncAudioIcon(playing) {
  state.isPlaying=playing;
  document.getElementById('music-player')?.classList.toggle('playing',playing);
  for(const button of document.querySelectorAll('#music-mini,#play-pause-btn')){
    const cls=button.querySelector('i').classList;
    cls.toggle('fa-pause',playing);cls.toggle('fa-play',!playing);
    button.setAttribute('aria-label',playing?'Pausar':'Reproducir');
  }
}
const songPlayer=document.getElementById('mp3-player');
const songSeek=document.getElementById('music-seek');
function musicTime(n){
  return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
}
function musicProgress(){
  const length=Number.isFinite(songPlayer.duration)?songPlayer.duration:0;
  songSeek.disabled=!length;songSeek.max=length||1;songSeek.value=songPlayer.currentTime||0;
  songSeek.setAttribute('aria-valuetext',musicTime(+songSeek.value));
  document.getElementById('music-now').textContent=musicTime(+songSeek.value);
  document.getElementById('music-total').textContent=length?musicTime(length):'–:––';
}
if(songPlayer&&songSeek){
  for(const event of ['timeupdate','loadedmetadata','emptied','durationchange'])songPlayer.addEventListener(event,musicProgress);
  songSeek.oninput=()=>{if(!songSeek.disabled){songPlayer.currentTime=Number(songSeek.value);musicProgress();}};
}
songPlayer?.addEventListener('play',()=>syncAudioIcon(true));
songPlayer?.addEventListener('pause',()=>syncAudioIcon(false));
songPlayer?.addEventListener('ended',nextSong);

function showTab(tabId) { window.Rincon.show(tabId); }

/* ═══════════════════════════════════════
   TOAST NOTIFICACIÓN
═══════════════════════════════════════ */
function showToast(msg) {
  const toastEl = document.getElementById('love-toast');
  const msgEl   = document.getElementById('toast-msg');
  if (!toastEl) return;
  if (msgEl) msgEl.textContent = msg;
  new bootstrap.Toast(toastEl, { delay: 3500 }).show();
}

function initAlbumAnimations() {
  document.querySelectorAll('#album-grid .album-item').forEach(item=>item.classList.add('revealed'));
  window.Recuerdos?.refresh();
}
function openLightbox(el) { window.Recuerdos?.openPhoto(el); }
