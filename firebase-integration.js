'use strict';

/* ════════════════════════════════════════════
   CORRECCIÓN PRINCIPAL:
   - Se elimina la doble inicialización de Firebase
     (firebase-config.js ya lo hace con el check apps.length)
   - Se agrega loadAndApplyEditableContent() para AMBOS usuarios
   - El editor visual (botón lápiz) solo se activa para natito
   - Se agrega chat interno natito ↔ snupi en tiempo real
════════════════════════════════════════════ */

// Reutilizar referencias globales de firebase-config.js
const auth    = window.auth;
const db      = window.db;

/* ════════════════════════════════════════════
   HELPERS DE SEGURIDAD
════════════════════════════════════════════ */
function isAllowedEmail(email) {
  return ALLOWED_EMAILS.includes((email || '').toLowerCase());
}

function isNatitoUser() {
  return (auth.currentUser?.email || '').toLowerCase() === USERNAME_TO_EMAIL.natito;
}

/* ════════════════════════════════════════════
   PANEL PRIVADO (CONTROL VISUAL)
════════════════════════════════════════════ */
function initPrivatePanel() {
  const panelTab = document.getElementById('tab-panel');
  const panelBtn = document.getElementById('tab-btn-panel');
  const user = window._currentUser;
  if (!panelTab || !panelBtn || !user) return;
  const allowed = isAllowedEmail(user.email || '');
  panelBtn.style.display = allowed ? '' : 'none';
  panelTab.style.display = 'none';
  const musicAdmin = document.getElementById('music-admin-fields');
  if (musicAdmin) musicAdmin.hidden = !isNatitoUser();
}

/* ════════════════════════════════════════════
   1. AUTH GUARD — si no hay sesión → login
════════════════════════════════════════════ */
auth.onAuthStateChanged(async user => {
  if (!user) { window.location.href = 'login.html'; return; }

  const signedEmail = (user.email || '').toLowerCase();
  if (!isAllowedEmail(signedEmail)) {
    await auth.signOut();
    window.location.href = 'login.html';
    return;
  }

  // Firebase puede restaurar la sesión antes de que carguen el menú y el editor.
  if (document.readyState === 'loading') {
    await new Promise(resolve => document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  }
  if (auth.currentUser?.uid !== user.uid) return;
  window._currentUser     = user;
  window._currentUsername = Object.keys(USERNAME_TO_EMAIL).find(name => USERNAME_TO_EMAIL[name] === signedEmail) || 'amor';
  try { sessionStorage.setItem('_lu', window._currentUsername); } catch {}

  const nameEl = document.getElementById('user-display-name');
  if (nameEl) nameEl.textContent = window._currentUsername;

  initPrivatePanel();
  window.Rincon.restore();
  window.Recuerdos?.connect(user);

  /* ──────────────────────────────────────────────
     CARGA DE CONTENIDO EDITABLE PARA AMBOS USUARIOS
     Este era el bug principal: solo natito llamaba al editor
     y cargaba los datos editados. snupi siempre veía el
     contenido hardcodeado original porque nunca leía Firestore.
     ────────────────────────────────────────────── */
  await loadAndApplyEditableContent();

  // Editor visual: SOLO para natito
  if (isNatitoUser() && typeof window.initNatitoEditor === 'function') {
    window.initNatitoEditor();
  }

  // Cargar datos dinámicos
  loadDynamicCartas();
  loadDynamicAlbum();
  loadDynamicMusica();

  // Chat para ambos usuarios
  initChat();
  window.Avisos?.start();
});

/* ════════════════════════════════════════════
   1B. CARGAR Y APLICAR CONTENIDO EDITABLE
   Se ejecuta para natito Y snupi. Aplica en runtime:
   preguntas, storyLines, textos, flip cards, puzzle image.
════════════════════════════════════════════ */
async function loadAndApplyEditableContent() {
  try {
    const snap = await db.collection('editor_data').doc('content').get();
    if (!snap.exists) { window._editableContent = {}; return; }
    const data = snap.data() || {};

    window._editableContent = data;
    window.PageContent.apply(data);

    console.log('✅ Contenido editable aplicado para:', window._currentUsername);
  } catch (err) {
    window._editableContentError = err;
    console.warn('No se pudo cargar contenido editable:', err);
  }
}

function setHtmlSafe(selector, value) {
  if (!value) return;
  const el = document.querySelector(selector);
  if (el) el.innerHTML = value;
}

function setTextSafe(selector, value) {
  if (!value) return;
  const el = document.querySelector(selector);
  if (el) el.textContent = value;
}

/* ════════════════════════════════════════════
   2. SECCIÓN SORPRESA FLOTANTE 💌
════════════════════════════════════════════ */
function injectSurpriseSection() {
  const html = `
  <button id="surprise-float-btn" class="surprise-float-btn" onclick="openSurprise()" aria-label="Sección secreta">💌<span class="surprise-badge">✨</span></button>
  <div id="surprise-modal" class="surprise-modal" role="dialog" aria-modal="true">
    <div class="surprise-backdrop" onclick="closeSurprise()"></div>
    <div class="surprise-content" id="surprise-content">
      <div id="surprise-lock-phase" class="surprise-phase active">
        <button class="surprise-close" onclick="closeSurprise()">✕</button>
        <div class="sp-deco">✦ ✦ ✦</div>
        <div class="sp-icon">🔐</div>
        <h2 class="sp-title">Eres muy especial <br/><em> para mi 🌹 </em></h2>
        <p class="sp-hint">Ingresa la clave q me se yo nms </p>
        <div class="sp-pin-display" id="sp-pin-display"></div>
        <div class="sp-keypad">
          ${[1,2,3,4,5,6,7,8,9,'⌫',0,'✓'].map(k=>`<button class="sp-key ${k==='✓'?'sp-key-ok':k==='⌫'?'sp-key-del':''}" onclick="spKeyPress('${k}')">${k}</button>`).join('')}
        </div>
        <p class="sp-error" id="sp-error"></p>
      </div>
      <div id="surprise-question-phase" class="surprise-phase">
        <button class="surprise-close" onclick="closeSurprise()">✕</button>
        <div class="sp-hearts-bg" aria-hidden="true"><span>💖</span><span>🌸</span><span>💛</span><span>✨</span><span>💕</span><span>🌹</span><span>💖</span><span>🌸</span></div>
        <div class="sp-ring-wrap"><div class="sp-ring-pulse"></div><div class="sp-ring-pulse sp-ring-pulse-2"></div><div class="sp-icon sp-icon-ring">💍</div></div>
        <h2 class="sp-title sp-title-special">espero<br/> que le guste.<br/><em>eres mi vida sabías¿</em></h2>
        <div class="sp-divider-stars" aria-hidden="true">✦ ✦ ✦</div>
        <p class="sp-subtitle-q">Te lo queria decir antes, pero me daba cosita, pero estoy demasiado seguro de que quiero estár contigo.<br/>Estar a tu lado me hace tan felizzz y espero que también te de seguridad que yo solo quiero estar contigo<br/>y por eso queria preguntarte esto...</p>
        <p class="sp-big-question">¿Quieres<br/><em>pololear conmigo?</em> 💍</p>
        <div class="sp-answer-btns">
          <button class="sp-btn-si" onclick="surpriseAnswer('si')"><span class="sp-btn-icon">🐱</span><span>¡Sí, quiero!</span></button>
          <button class="sp-btn-no" onclick="surpriseAnswer('no')"><span class="sp-btn-icon">😢</span><span>No…</span></button>
        </div>
      </div>
      <div id="surprise-yes-phase" class="surprise-phase">
        <div class="surprise-confetti" id="surprise-confetti"></div>
        <button class="surprise-close" onclick="closeSurprise()">✕</button>
        <div class="sp-deco">🎉 💖 🎉</div>
        <div class="sp-gif-wrap"><img src="https://media3.giphy.com/media/v1.Y2lkPTc5MGI3NjExc2F0cXl4MHFyNG1pOTRwdzZmcWwxbm9kcGFsdTl4aWRtdTZhZG82NyZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/1kymxb4RCuOwE/giphy.gif" alt="snoopy" class="sp-gif sp-gif-yes" /></div>
        <h2 class="sp-title sp-title-yes">¡¡Me dijo que siiiiiii!!!!!!! 🎊</h2>
        <p class="sp-msg-yes">Esto solo es el comienzo mi vida, te amo muchisimo 🌸😿<br/><br/>Prometo estar siempre para tí .<br/>Eres mi persona favorita .<br/><br/><em>Te amo infinitamente, mi nupi limda 💖</em></p>
        <p class="sp-hearts-row">💖 💛 🌸 💖 🌸 💛 💖</p>
      </div>
      <div id="surprise-no-phase" class="surprise-phase">
        <button class="surprise-close" onclick="closeSurprise()">✕</button>
        <div class="sp-deco">😿 🥺 😿</div>
        <div class="sp-gif-wrap"><img src="https://media0.giphy.com/media/v1.Y2lkPTc5MGI3NjExd2RuMTdtbHA0eHZ3MG5iaWI3OWtueG5lN2ZieHBxbXo2cmF1dDIzeSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/8boMf1VXVHoJy/giphy.gif" alt="troste snupi" class="sp-gif sp-gif-no" /></div>
        <h2 class="sp-title sp-title-no">Está bien… 🥺</h2>
        <p class="sp-msg-no">I hate U bromita se que no me dirás q n0ooo t amo ASJDaskda💕<br/><br/>Este gatito y yo 😿😿😿<br/>pq te ganó la curiosidad y querias saber que habia en el no ASHJDAS TAMOOOOOO 🐱</p>
        <button class="sp-btn-retry" onclick="surpriseRetry()">💖 Quiero cambiar mi respuesta</button>
      </div>
    </div>
  </div>`;
  document.body.insertAdjacentHTML('beforeend', html);
}

let spPinValue = '';
window.spKeyPress = function(k) {
  if (k==='⌫'){spPinValue=spPinValue.slice(0,-1);renderSpPin();return;}
  if (k==='✓'){checkSecretPin();return;}
  if (spPinValue.length>=8) return;
  spPinValue+=k; renderSpPin();
};
function renderSpPin(){
  const el=document.getElementById('sp-pin-display');
  if(!el) return;
  el.innerHTML=Array.from({length:8},(_,i)=>`<span class="sp-dot ${i<spPinValue.length?'filled':''}"></span>`).join('');
}
function checkSecretPin(){
  if(spPinValue===SECRET_PIN){showSurprisePhase('surprise-question-phase');}
  else{
    const errEl=document.getElementById('sp-error');
    if(errEl){errEl.textContent='Código incorrecto 💔 intenta de nuevo';errEl.style.opacity='1';}
    const content=document.getElementById('surprise-content');
    if(content){content.classList.add('shake');setTimeout(()=>content.classList.remove('shake'),450);}
    spPinValue='';renderSpPin();
    setTimeout(()=>{if(errEl)errEl.style.opacity='0';},2000);
  }
}
window.surpriseAnswer=function(answer){
  if(answer==='si'){showSurprisePhase('surprise-yes-phase');launchSurpriseConfetti();}
  else{showSurprisePhase('surprise-no-phase');}
};
window.surpriseRetry=function(){showSurprisePhase('surprise-question-phase');};
function showSurprisePhase(id){
  document.querySelectorAll('.surprise-phase').forEach(p=>p.classList.remove('active'));
  const el=document.getElementById(id);if(el)el.classList.add('active');
}
function launchSurpriseConfetti(){
  const area=document.getElementById('surprise-confetti');if(!area)return;
  const items=['💖','🌸','✨','💛','🎊','💕','🥳','🌟'];
  for(let i=0;i<60;i++){
    const c=document.createElement('div');c.className='sc-piece';
    c.textContent=items[Math.floor(Math.random()*items.length)];
    c.style.left=Math.random()*100+'%';c.style.top='-10%';
    c.style.fontSize=(.9+Math.random()*1.1)+'rem';
    c.style.animationDuration=(1.5+Math.random()*2)+'s';
    c.style.animationDelay=(Math.random()*1.2)+'s';
    area.appendChild(c);
  }
  setTimeout(()=>{if(area)area.innerHTML='';},4000);
}
window.openSurprise=function(){
  spPinValue='';renderSpPin();showSurprisePhase('surprise-lock-phase');
  document.getElementById('surprise-modal').classList.add('open');
  document.body.style.overflow='hidden';
};
window.closeSurprise=function(){
  document.getElementById('surprise-modal').classList.remove('open');
  document.body.style.overflow='';
};

/* ════════════════════════════════════════════
   3. JUEGO DE MEMORIA
════════════════════════════════════════════ */
const memoryData=[
  {emoji:'💖',label:'Amor'},{emoji:'🌸',label:'Flores'},{emoji:'🎵',label:'Música'},
  {emoji:'🌙',label:'Noche'},{emoji:'☕',label:'Café'},{emoji:'🌍',label:'Mundo'},
  {emoji:'✨',label:'Magia'},{emoji:'🐱',label:'Gatito'}
];
let memCards=[],memFlipped=[],memSolved=0,memLocked=false;
function initMemoryGame(){
  const grid=document.getElementById('memory-grid');if(!grid)return;
  const pairs=[...memoryData,...memoryData].sort(()=>Math.random()-.5);
  memCards=[];memFlipped=[];memSolved=0;memLocked=false;grid.innerHTML='';
  pairs.forEach((item,i)=>{
    const card=document.createElement('div');card.className='mem-card';
    card.dataset.index=i;card.dataset.label=item.label;
    card.innerHTML=`<div class="mem-card-inner"><div class="mem-front">💌</div><div class="mem-back">${item.emoji}</div></div>`;
    card.onclick=()=>handleMemoryClick(i);grid.appendChild(card);
    memCards.push({el:card,label:item.label,flipped:false,matched:false});
  });
  const counter=document.getElementById('memory-counter');
  if(counter)counter.textContent=`0 / ${memoryData.length} pares`;
}
function handleMemoryClick(index){
  if(memLocked)return;const card=memCards[index];
  if(!card||card.flipped||card.matched)return;
  card.flipped=true;card.el.classList.add('flipped');memFlipped.push(index);
  if(memFlipped.length===2){
    memLocked=true;const[a,b]=memFlipped;
    if(memCards[a].label===memCards[b].label){
      memCards[a].el.classList.add('matched');memCards[b].el.classList.add('matched');
      memCards[a].matched=true;memCards[b].matched=true;memSolved++;memFlipped=[];memLocked=false;
      const counter=document.getElementById('memory-counter');
      if(counter)counter.textContent=`${memSolved} / ${memoryData.length} pares`;
      if(memSolved===memoryData.length)setTimeout(memoryComplete,600);
    }else{
      setTimeout(()=>{
        memCards[a].el.classList.remove('flipped');memCards[b].el.classList.remove('flipped');
        memCards[a].flipped=false;memCards[b].flipped=false;memFlipped=[];memLocked=false;
      },1100);
    }
  }
}
function memoryComplete(){
  const msgEl=document.getElementById('memory-msg');const btnWrap=document.getElementById('memory-unlock-wrap');
  if(msgEl){msgEl.textContent='¡Lo encontraste todo! Igual que encontraste mi corazón 💖';msgEl.style.opacity='1';}
  if(btnWrap)btnWrap.style.display='block';
}

/* ════════════════════════════════════════════
   4. JUEGO: ORDENA LA HISTORIA
════════════════════════════════════════════ */
const historyPhrases=[
  {id:1,text:"Hablamos en el cum de la tama y me curé bastamte ASJDAJASDKSAK✨"},
  {id:2,text:"Me enviaste soli, luego te meti a cf, después me dist laik a historia random y te hablé ASJsadjasjdas💬"},
  {id:3,text:" T invité a salir y te fui a buscar al preu en cande y tomamos cafecito🌸"},
  {id:4,text:"Comenzamos a salir seguido y te volviste parte de mi semana 💌"},
  {id:5,text:"Halloweennnnnn nuestra primera noche que dormimos juntoss 💖"},
  {id:6,text:" Comenzaron las salidas a la playita y te dije te quiero en un dia de noviembre que fuimos a comer pizza y habia vientito un poco heladito🌟"},
  {id:7,text:"Me dijiste te amo mientras dormia y tmb fuiste el mjr regalo que he tenido💖✨"},
  {id:8,text:"Nos dijimos te amo en la playita y se me pusieron los ojos llorosos y tu lloraste pq me amas mucho 💌✨"},
  {id:9,text:"Te pedí que fueras mi novia y me dijiste que si, asíq ahora somos novios y estamos muy enamoradossss 💛💛 ✨"}
];
window.historyPhrases = historyPhrases;
let sortDragSrc=null,sortOrder=[];
function initSortGame(){
  const container=document.getElementById('sort-phrases');if(!container)return;
  sortOrder=[...window.historyPhrases].sort(()=>Math.random()-.5);container.innerHTML='';
  sortOrder.forEach((phrase,i)=>{
    const item=document.createElement('div');item.className='sort-item';
    item.draggable=true;item.dataset.id=phrase.id;
    item.innerHTML=`<span class="sort-num">${i+1}</span><span class="sort-text">${escapeHtml(phrase.text)}</span>`;
    item.addEventListener('dragstart',e=>{sortDragSrc=item;item.classList.add('dragging');e.dataTransfer.effectAllowed='move';});
    item.addEventListener('dragend',()=>item.classList.remove('dragging'));
    item.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';});
    item.addEventListener('dragenter',()=>item.classList.add('drag-over'));
    item.addEventListener('dragleave',()=>item.classList.remove('drag-over'));
    item.addEventListener('drop',e=>{
      e.preventDefault();item.classList.remove('drag-over');
      if(sortDragSrc&&sortDragSrc!==item){
        const items=[...container.children];
        const fromIdx=items.indexOf(sortDragSrc);const toIdx=items.indexOf(item);
        if(fromIdx<toIdx)container.insertBefore(sortDragSrc,item.nextSibling);
        else container.insertBefore(sortDragSrc,item);
        updateSortNumbers();
      }
    });
    let touchSrc=null;
    item.addEventListener('touchstart',e=>{touchSrc=item;item.classList.add('dragging');},{passive:true});
    item.addEventListener('touchend',e=>{
      item.classList.remove('dragging');
      const touch=e.changedTouches[0];
      const target=document.elementFromPoint(touch.clientX,touch.clientY)?.closest('.sort-item');
      if(target&&target!==touchSrc&&touchSrc){
        const items=[...container.children];
        const fromIdx=items.indexOf(touchSrc);const toIdx=items.indexOf(target);
        if(fromIdx<toIdx)container.insertBefore(touchSrc,target.nextSibling);
        else container.insertBefore(touchSrc,target);
        updateSortNumbers();
      }
    });
    container.appendChild(item);
  });
  const msgEl=document.getElementById('sort-msg');const btnWrap=document.getElementById('sort-unlock-wrap');
  if(msgEl){msgEl.textContent='';msgEl.className='sort-msg';}if(btnWrap)btnWrap.style.display='none';
}
function updateSortNumbers(){
  document.querySelectorAll('#sort-phrases .sort-num').forEach((num,i)=>{num.textContent=i+1;});
}
window.checkSortOrder=function(){
  const items=[...document.querySelectorAll('#sort-phrases .sort-item')];
  const order=items.map(el=>parseInt(el.dataset.id));const correct=window.historyPhrases.map(p=>p.id);
  const msgEl=document.getElementById('sort-msg');const btnWrap=document.getElementById('sort-unlock-wrap');
  if(JSON.stringify(order)===JSON.stringify(correct)){
    if(msgEl){msgEl.textContent='¡Perfecta! Así fue nuestra historia… y así la llevas en el corazón 💖';msgEl.className='sort-msg sort-msg-ok';}
    if(btnWrap)btnWrap.style.display='block';
    items.forEach(el=>el.classList.add('sort-correct'));
  }else{
    if(msgEl){msgEl.textContent='Hmm… el orden no es exacto, pero el amor sí 🌸 ¡Sigue intentando!';msgEl.className='sort-msg sort-msg-wrong';}
    items.forEach(el=>{el.classList.add('sort-wrong');setTimeout(()=>el.classList.remove('sort-wrong'),1000);});
  }
};

/* ════════════════════════════════════════════
   5. QUIZ EMOCIONAL
════════════════════════════════════════════ */
const emojiQuiz = [
  {
    pregunta: "Si pudiéramos ir a cualquier lugar ahora mismo, ¿a dónde iríamos? 🌍",
    opciones: [
      { texto: "Una playa desierta 🏖️", resp: "A tomar sol juntos, comer rolls con juguito de naranja sin prisa y sin nadie, solo nosotros dos. Eso suena dms perfecto." },
      { texto: "Una ciudad nueva 🏙️", resp: "Explorando calles desconocidas, perdiéndonos y luego tratando de encontrarnos o encontrar lugares. ¡Me encantaría!" },
      { texto: "Una cabaña en el bosque 🌲", resp: "Lejos del ruido que genera la gente d mrda, solo el sonido de la naturaleza y tu voz. El plan más romántico algo como llifén entre bosque y playita es lo mjr del mundo contigo." },
      { texto: "Quedarnos en casa 🏠", resp: "A veces el mejor lugar del mundo es estar en casa contigo, alimentarte y poder dormir sin ropa contigo. No necesito nada más." }
    ]
  },
  {
    pregunta: "¿Cuál sería nuestro plan perfecto para un sábado? 🌸",
    opciones: [
      { texto: "Desayuno largo y rico ☕", resp: "Café o tecito, tostadas con huevito o mantequilla, y tú frente a mí mientras escuchamos las olas en curiñanco o estamos con los gatitos en mi casa. Los sábados deberían ser todos así." },
      { texto: "Salir a caminar sin rumbo 🚶‍♂️🚶‍♀️", resp: "Sin destino fijo, solo la mano de alguien que amas con tu alma !!!!osea yo¡¡¡ . Eso es libertad." },
      { texto: "Ver películas todo el día 🎬", resp: "Manta, snacks, y tú. Eso es lo que necesito para ser la persona más feliz, mentira no necesito todo eso, solo con estar contigo soy el más feliz, pero igual es buen plan." },
      { texto: "Sorprenderme con algo 🎁", resp: "Me encanta que quieras sorprenderme, como con el album. Cada momento contigo ya es una sorpresa bonita como tus ojos al mirarme." }
    ]
  },
  {
    pregunta: "¿Qué canción describe mejor lo que sientes ahora? 🎵",
    opciones: [
      { texto: "Una canción lenta y romántica estilo macccc 🎻", resp: "De esas que ponen en las películas cuando los protagonistas finalmente se miran. Eso somos." },
      { texto: "Algo alegre y bailable su sinaka 💃", resp: "Pq el gozo contigo es lo mjr q hay. ¡t amo!!!!" },
      { texto: "Una canción tranquila de verano 🌊", resp: "Como ese momento en el que estamos en la playita relajados escuchando musica y abrazandonos." },
      { texto: "Algo profundo con letra bonita 📝", resp: "Pq con esas canciones te acuerdas de mi 🐱 y yo tmbbbbb pq te dediqué una cancion q nunca en la vida iba a dedicar x nada del mundo pero te la mereces!!!!!! aun que no es tan profunda la letra pero es una de mis canciones favoritas de hace muchisimos años atrás!!." }
    ]
  }
];

window.emojiQuiz = emojiQuiz;
let quizIndex = 0;
let quizResponses = [];

function initEmotionalQuiz() {
  quizIndex = 0;
  quizResponses = [];
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const q = window.emojiQuiz[quizIndex];
  const qEl = document.getElementById('equiz-question');
  const optsEl = document.getElementById('equiz-options');
  const countEl = document.getElementById('equiz-counter');
  const respEl = document.getElementById('equiz-response');
  const resultEl = document.getElementById('equiz-result');
  const cardEl = document.getElementById('equiz-card');
  const finalEl = document.getElementById('equiz-final');

  if (!q) return;

  if (resultEl) resultEl.style.display = 'none';
  if (finalEl) finalEl.style.display = 'none';
  if (cardEl) cardEl.style.display = 'block';

  if (qEl) qEl.textContent = q.pregunta;
  if (countEl) countEl.textContent = `${quizIndex + 1} / ${window.emojiQuiz.length}`;
  if (respEl) {
    respEl.textContent = '';
    respEl.style.opacity = '0';
  }

  if (optsEl) {
    optsEl.innerHTML = '';
    q.opciones.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'equiz-opt';
      btn.textContent = opt.texto;
      btn.onclick = () => handleQuizAnswer(opt.resp, btn, optsEl);
      optsEl.appendChild(btn);
    });
  }
}

function handleQuizAnswer(respText, btnEl, optsEl) {
  optsEl.querySelectorAll('button').forEach(b => {
    b.disabled = true;
    b.classList.remove('selected');
  });

  btnEl.classList.add('selected');
  quizResponses.push(respText);

  const respEl = document.getElementById('equiz-response');
  if (respEl) {
    respEl.textContent = respText;
    respEl.style.transition = 'opacity .5s ease';
    respEl.style.opacity = '1';
  }

  setTimeout(() => {
    quizIndex++;
    if (quizIndex < window.emojiQuiz.length) {
      renderQuizQuestion();
    } else {
      showQuizFinal();
    }
  }, 2000);
}

function showQuizFinal() {
  const card = document.getElementById('equiz-card');
  const finalEl = document.getElementById('equiz-final');
  const resultEl = document.getElementById('equiz-result');

  if (card) card.style.display = 'none';
  if (resultEl) resultEl.style.display = 'none';

  if (finalEl) {
    finalEl.style.display = 'block';
    finalEl.innerHTML = `
      <div class="q-heart">💖</div>
      <h3 style="margin-bottom:.6rem;">Nuestro quiz emocional terminó ✨</h3>
      <p style="line-height:1.6;">
        Cada respuesta tuya me hace sentir más cerquita de ti, más enamorado y más seguro de que quiero seguir viviendo muchísimos momentos bonitos contigo.
      </p>
      <p style="line-height:1.6;margin-top:.8rem;">
        Gracias por responder este quiz, mi amorcito hermoso. Eres mi lugar favorito. 💕
      </p>
    `;
  }

  if(finalEl) {
    const more=document.createElement('button');
    more.className='btn-romantic';more.textContent='Ver mis cartas';
    more.onclick=()=>showScreen('cards-screen');finalEl.append(more);
  }
}

window.initEmotionalQuiz = initEmotionalQuiz;

/* ════════════════════════════════════════════
   6. CARGAR CARTAS / ÁLBUM / MÚSICA
════════════════════════════════════════════ */
let stopLetters;
window.loadDynamicCartas=function(){
  const list=document.getElementById('dynamic-cards-grid') || document.getElementById('cartas-list');
  if(!list)return;
  const uid=auth.currentUser?.uid;
  stopLetters?.();
  stopLetters=db.collection('cartas').onSnapshot(snap=>{
    if(!uid || auth.currentUser?.uid!==uid)return;
    const letters=snap.docs.map(doc=>{
      const d=doc.data({serverTimestamps:'estimate'})||{};
      return {
        id:doc.id,
        title:String(d.titulo||'Sin título'),author:String(d.autor||'natito'),
        date:d.fecha?.toDate?.() || null,
        html:d.formato==='html' ? window.PageContent.sanitize(d.contenido||'') : escapeHtml(d.contenido||'').replace(/\n/g,'<br>')
      };
    }).sort((a,b)=>(b.date?.getTime()||0)-(a.date?.getTime()||0));
    window.Recuerdos.setLetters(letters);
    list.replaceChildren();
    if(!letters.length)list.innerHTML='<div class="dyn-empty">Aún no hay cartitas guardadas ✉️</div>';
    letters.forEach(letter=>{
      const item=document.createElement('article');
      item.className='dyn-card';
      item.innerHTML=`
        <div class="dyn-card-header">
          <span class="dyn-card-icon">💌</span>
          <span class="dyn-card-autor">${escapeHtml(letter.author)}</span>
        </div>
        <h3 class="dyn-card-titulo">${escapeHtml(letter.title)}</h3>
        <div class="dyn-card-texto">${letter.html}</div>
        <div class="dyn-card-fecha">${letter.date ? formatDate(letter.date) : 'Con amor 💖'}</div>`;
      list.appendChild(item);
    });
  },()=>window.Recuerdos.setLetters(null));
};
function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildSpotifyEmbedUrl(url) {
  if (!url) return '';
  const clean = String(url).trim();

  if (clean.includes('open.spotify.com/embed/')) return clean;

  const match = clean.match(/open\.spotify\.com\/(track|album|playlist|episode|artist)\/([a-zA-Z0-9]+)/);
  if (match) {
    const [, type, id] = match;
    return `https://open.spotify.com/embed/${type}/${id}`;
  }

  return clean;
}

window.loadDynamicAlbum = async function () {
  const grid = document.getElementById('album-grid');
  if (!grid) return;

  try {
    Array.from(grid.querySelectorAll('.album-item.dynamic-album-item, .album-empty')).forEach(el => el.remove());

    let snap;
    try {
      snap = await db.collection('fotos').get();
    } catch (_) {
      snap = await db.collection('fotos').get();
    }

    if (snap.empty) { window.Recuerdos?.refresh(); return; }

    const docs = snap.docs.slice().sort((a, b) => {
      const ad = a.data()?.fecha?.toMillis ? a.data().fecha.toMillis() : 0;
      const bd = b.data()?.fecha?.toMillis ? b.data().fecha.toMillis() : 0;
      return bd - ad;
    });

    docs.forEach(doc => {
      const d = doc.data() || {};
      const url = d.url || d.imageUrl || d.photoURL || d.src || d.downloadURL || '';
      const descripcion = d.descripcion || d.description || d.caption || '';

      if (!url) return;

      const item = document.createElement('div');
      item.dataset.photoId='foto-'+doc.id;
      item.className = 'album-item dynamic-album-item revealed';
      item.dataset.caption = descripcion;
      item.onclick = function () {
        if (typeof openLightbox === 'function') openLightbox(this);
      };

      item.innerHTML = `
        <div class="album-frame">
          <img src="${escapeAttr(url)}" alt="${escapeAttr(descripcion || 'Foto especial')}" loading="lazy" />
          <div class="album-overlay"><i class="fa-solid fa-expand"></i></div>
        </div>
        <p class="album-caption">${escapeHtml(descripcion || '')}</p>
      `;

      grid.appendChild(item);
    });

    if (typeof initAlbumAnimations === 'function') initAlbumAnimations();
  } catch (e) {
    console.warn('loadDynamicAlbum error:', e);
  }
};

window.loadDynamicMusica=async function(){
  const list=document.getElementById('spotify-songs-list');
  const empty=document.getElementById('spotify-no-songs');
  const embed=document.getElementById('spotify-embed-container');
  if(!list)return;
  try{
    Array.from(list.querySelectorAll('.spotify-song-item')).forEach(el=>el.remove());
    let snap;
    try { snap=await db.collection('musica').orderBy('fecha','desc').get(); }
    catch (_) { snap=await db.collection('musica').get(); }
    if(snap.empty){ if(empty) empty.style.display='block'; if(embed) embed.style.display='none'; return; }
    if(empty) empty.style.display='none';
    const docs=snap.docs.slice().sort((a,b)=>{
      const ad=a.data()?.fecha?.toMillis ? a.data().fecha.toMillis() : 0;
      const bd=b.data()?.fecha?.toMillis ? b.data().fecha.toMillis() : 0;
      return bd-ad;
    });
    let firstEmbed='';
    docs.forEach((doc,idx)=>{
      const d=doc.data()||{};
      const item=document.createElement('a');
      item.className='spotify-song-item';
      item.href=d.url||'#';
      item.target='_blank';
      item.rel='noopener noreferrer';
      item.innerHTML=`<span class="spotify-song-name"><i class="fa-brands fa-spotify"></i> ${escapeHtml(d.nombre||'Canción')}</span><span class="spotify-song-open">Abrir</span>`;
      list.appendChild(item);
      if(idx===0) firstEmbed = buildSpotifyEmbedUrl(d.url||'');
    });
    if(embed){
      if(firstEmbed){
        embed.innerHTML=`<iframe style="border-radius:12px" src="${escapeAttr(firstEmbed)}" width="100%" height="152" frameborder="0" allowfullscreen="" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
        embed.style.display='block';
      } else {
        embed.innerHTML='';
        embed.style.display='none';
      }
    }
  }catch(e){console.warn('loadDynamicMusica error:',e);}
};

/* ════════════════════════════════════════════
   7. PANEL: ENVIAR CARTA / UPLOAD FOTO / MÚSICA
════════════════════════════════════════════ */
window.saveSharedLetter=async(titulo,contenido)=>{
  const ref=await db.collection('cartas').add({
    titulo,contenido,fecha:firebase.firestore.FieldValue.serverTimestamp(),autor:window._currentUsername
  });
  window.Avisos?.event('cartas',ref.id);
  return ref;
};
window.createCarta=async function(){
  const btn=document.getElementById('create-carta-btn');
  const tituloEl=document.getElementById('carta-titulo-input');
  const contenidoEl=document.getElementById('carta-contenido-input');
  if(!tituloEl||!contenidoEl)return;
  const titulo=tituloEl.value.trim();
  const contenido=contenidoEl.value.trim();
  if(!titulo||!contenido){showCartaStatus('Completa título y contenido 💌','error');return;}
  if(btn){btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Guardando…';}
  try{
    await window.saveSharedLetter(titulo,contenido);
    showCartaStatus('¡Carta enviada con amor! 💖','ok');
    tituloEl.value=''; contenidoEl.value='';
  }catch(err){console.error(err);showCartaStatus('Error al guardar. Intenta de nuevo 😔','error');}
  finally{if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-paper-plane me-2"></i>Enviar carta';}}
};
window.enviarCarta = window.createCarta;

window.addMusica=async function(){
  if (!isNatitoUser()) return;
  const nameInput=document.getElementById('musica-nombre-input');
  const urlInput=document.getElementById('musica-url-input');
  const btn=document.getElementById('add-musica-btn');
  const status=document.getElementById('musica-status');
  const nombre=nameInput?.value?.trim()||'';
  const url=urlInput?.value?.trim()||'';
  if(!nombre||!url){
    if(status){status.textContent='Completa nombre y enlace de Spotify 🎵';status.className='panel-status status-error';status.style.display='block';}
    return;
  }
  if(btn){btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin me-2"></i>Guardando…';}
  try{
    await db.collection('musica').add({
      nombre,
      url,
      fecha:firebase.firestore.FieldValue.serverTimestamp(),
      autor:window._currentUsername||'natito'
    });
    if(status){status.textContent='Canción agregada 🎶';status.className='panel-status status-ok';status.style.display='block';}
    nameInput.value=''; urlInput.value='';
    await loadDynamicMusica();
  }catch(err){
    console.error(err);
    if(status){status.textContent='No se pudo guardar la canción';status.className='panel-status status-error';status.style.display='block';}
  }finally{
    if(btn){btn.disabled=false;btn.innerHTML='<i class="fa-solid fa-plus me-2"></i>Agregar canción';}
    if(status) setTimeout(()=>{status.style.display='none';},3000);
  }
};

function showUploadStatus(msg,type){
  const el=document.getElementById('upload-status');if(!el)return;
  el.textContent=msg;el.className='panel-status '+(type==='ok'?'status-ok':'status-error');
  el.style.display='block';setTimeout(()=>el.style.display='none',3000);
}
function showCartaStatus(msg,type){
  const el=document.getElementById('carta-status');if(!el)return;
  el.textContent=msg;el.className='panel-status '+(type==='ok'?'status-ok':'status-error');
  el.style.display='block';setTimeout(()=>el.style.display='none',3000);
}

/* ════════════════════════════════════════════
   8. LOGOUT
════════════════════════════════════════════ */
window.logoutUser=async function(){
  await window.Avisos?.logout();
  await auth.signOut();sessionStorage.clear();window.location.href='login.html';
};

function formatDate(date){
  if(!date)return'';
  return date.toLocaleDateString('es-CL',{year:'numeric',month:'long',day:'numeric'});
}

/* ════════════════════════════════════════════
   9. CHAT INTERNO natito ↔ snupi
   Colección: support_chat
   Campos: from, to, text, createdAt, read
   Además:
   - avisos opcionales para ambos dispositivos
   - apertura del chat desde service worker
════════════════════════════════════════════ */
let chatOpen = false;
let chatUnsubscribe = null;
let chatNewCount = 0;
window.openRinconChat=()=>{if(!chatOpen)window.toggleChat();};

function initChat() {
  injectChatUI();
  listenChatMessages();
}

const chatEl=id=>document.getElementById('chat-'+id);
const photoMarker=/^\[foto-unica:([a-f0-9-]{36})\]$/;
const otherUser=()=>window._currentUsername==='natito'?'snupi':'natito';
let photoTimer=0,chatSending=false;
function injectChatUI() {
  if(chatEl('widget'))return;
  document.body.insertAdjacentHTML('beforeend',`
    <button id="chat-float-btn" class="chat-float-btn" onclick="toggleChat()" aria-label="Chat">
      <span class="chat-badge" id="chat-badge"></span>
    </button>
    <dialog id="chat-widget" class="chat-widget" aria-labelledby="chat-name">
      <header class="chat-header">
        <button class="chat-close-btn" id="chat-close" aria-label="Volver" autofocus></button>
        <span id="chat-avatar" aria-hidden="true"></span>
        <strong id="chat-name"></strong>
        <span class="chat-sign">Tú y yo</span>
      </header>
      <div class="chat-messages" id="chat-messages" role="log" aria-live="polite" aria-label="Conversación"></div>
      <button id="chat-down" hidden>Ir al último mensaje ↓</button>
      <div id="chat-status" role="status"></div>
      <div class="chat-input-area">
        <input id="chat-take" type="file" accept="image/*" capture="environment" hidden>
        <input id="chat-pick" type="file" accept="image/*,.heic,.heif" hidden>
        <button id="chat-camera" aria-label="Tomar foto de una sola vista" title="Tomar foto de una sola vista">
          <svg class="rc-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6l2-3h4l2 3h3q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V9q0-3 3-3zM16 12.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg>
        </button>
        <button id="chat-library" aria-label="Elegir foto de una sola vista" title="Elegir foto de una sola vista"></button>
        <textarea id="chat-input" class="chat-input" rows="1" placeholder="Mensaje…" aria-label="Mensaje" enterkeyhint="send"></textarea>
        <button id="chat-send" class="chat-send-btn" aria-label="Enviar" disabled>
          <svg class="rc-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 18-7-7 18-3-8zM11 13 21 3"/></svg>
        </button>
      </div>
    </dialog>
    <dialog id="chat-photo" aria-labelledby="chat-caption">
      <header><h2 id="chat-caption"></h2><button id="chat-dismiss" aria-label="Cerrar foto"></button></header>
      <img id="chat-image" alt="Foto de una sola vista" draggable="false">
      <p id="chat-explain"></p>
      <button id="chat-confirm" class="rc-primary">Enviar para ver una vez</button>
    </dialog>`);
  chatEl('float-btn').prepend(Rincon.icon('chat'));
  chatEl('close').append(Rincon.icon('back'));
  chatEl('library').append(Rincon.icon('photos'));
  chatEl('dismiss').append(Rincon.icon('close'));
  if(document.body.classList.contains('rc-home'))document.getElementById('rc-chat').append(chatEl('badge'));
  chatEl('close').onclick=window.toggleChat;
  chatEl('widget').oncancel=e=>{e.preventDefault();window.toggleChat();};
  chatEl('widget').onclick=e=>{
    if(!chatOpen||e.target!==e.currentTarget)return;
    const r=e.currentTarget.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)window.toggleChat();
  };
  chatEl('input').oninput=adjustComposer;
  chatEl('input').onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();window.sendChatMessage();}
  };
  chatEl('send').onclick=window.sendChatMessage;
  chatEl('send').onpointerdown=e=>e.preventDefault();
  chatEl('down').onclick=chatBottom;
  chatEl('messages').onscroll=()=>{chatEl('down').hidden=nearBottom();};
  for(const event of ['resize','scroll'])window.visualViewport?.addEventListener(event,fitChat);
  instantPhotos.init();
}
function fitChat(){
  if(!chatOpen)return;
  const end=nearBottom(),v=window.visualViewport,style=chatEl('widget').style;
  style.setProperty('--chat-top',(v?.offsetTop||0)+'px');
  style.setProperty('--chat-height',(v?.height||innerHeight)+'px');
  if(end)chatBottom();
}
function nearBottom(){
  const m=chatEl('messages');return m.scrollHeight-m.scrollTop-m.clientHeight<70;
}
function chatBottom(){
  const m=chatEl('messages');m.scrollTop=m.scrollHeight;chatEl('down').hidden=true;
}
function adjustComposer(){
  const input=chatEl('input'),end=nearBottom();
  input.style.height='auto';input.style.height=Math.min(input.scrollHeight+2,116)+'px';
  chatEl('send').disabled=!input.value.trim()||chatSending;
  if(end)chatBottom();
}
window.toggleChat=function(){
  const widget=chatEl('widget');
  if(!widget)return;
  chatOpen=!chatOpen;
  widget.classList.toggle('chat-widget-open',chatOpen);
  document.documentElement.classList.toggle('in-chat',chatOpen);
  if(!chatOpen){
    clearInterval(photoTimer);instantPhotos.close();widget.close();return;
  }
  chatEl('name').textContent=otherUser()==='snupi'?'Snupi':'Natito';
  chatEl('avatar').className=otherUser()==='snupi'?'rc-snupi-pic':'rc-frog-pic';
  chatNewCount=0;updateChatBadge();
  widget.showModal();fitChat();adjustComposer();chatBottom();
  markMessagesRead();instantPhotos.refresh();
  photoTimer=setInterval(instantPhotos.refresh,30000);
};
async function writeChat(text){
  const from=window._currentUsername;
  if(!['natito','snupi'].includes(from))throw Error();
  const ref=await db.collection('support_chat').add({
    from,to:otherUser(),text,createdAt:firebase.firestore.FieldValue.serverTimestamp(),read:false
  });
  window.Avisos?.event('chat',ref.id);
}
window.sendChatMessage=async function(){
  const input=chatEl('input'),text=input?.value.trim();
  if(!text||chatSending)return;
  if(photoMarker.test(text)){chatEl('status').textContent='Usa el botón de la cámara para mandar una foto.';return;}
  chatSending=true;chatEl('status').textContent='';input.value='';adjustComposer();chatBottom();
  try{await writeChat(text);}
  catch{
    input.value=text+(input.value?'\n'+input.value:'');
    chatEl('status').textContent='No se pudo enviar. Tu mensaje sigue aquí.';
  }finally{chatSending=false;adjustComposer();}
};
function listenChatMessages(){
  chatUnsubscribe?.();
  chatUnsubscribe=db.collection('support_chat').orderBy('createdAt','asc').onSnapshot(snap=>{
    const msgs=chatEl('messages');
    if(!msgs)return;
    const me=window._currentUsername,keepEnd=nearBottom(),pos=msgs.scrollTop;
    const {node}=Rincon,fragment=document.createDocumentFragment();
    let day='',unread=0;
    const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
    for(const doc of snap.docs){
      const d=doc.data({serverTimestamps:'estimate'})||{};
      const mine=d.from===me;
      if(mine?d.to!==otherUser():d.to!==me||d.from!==otherUser())continue;
      if(!mine&&!d.read)unread++;
      const date=d.createdAt?.toDate?.()||new Date();
      if(day!==date.toDateString()){
        day=date.toDateString();
        const label=day===today.toDateString()?'Hoy':day===yesterday.toDateString()?'Ayer':
          date.toLocaleDateString('es-CL',{day:'numeric',month:'short',year:date.getFullYear()!==today.getFullYear()?'numeric':undefined});
        fragment.append(node('div','chat-day',label));
      }
      const bubble=node('div','chat-bubble chat-bubble-'+(mine?'me':'them'));
      const id=photoMarker.exec(d.text)?.[1];
      bubble.append(id?instantPhotos.tile(id,mine):node('div','chat-bubble-text',d.text||''));
      const meta=node('div','chat-bubble-meta');
      meta.append(node('time','chat-time',date.toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit',hour12:false})));
      if(mine&&!id)meta.append(node('span','chat-read',d.read?'✓✓':'✓'));
      bubble.append(meta);fragment.append(bubble);
    }
    if(!fragment.childNodes.length)fragment.append(node('div','chat-empty-msg','Escríbele algo bonito ♡'));
    msgs.replaceChildren(fragment);
    if(keepEnd)chatBottom();else{msgs.scrollTop=pos;chatEl('down').hidden=nearBottom();}
    chatNewCount=chatOpen?0:unread;updateChatBadge();
    if(chatOpen){if(unread)markMessagesRead();instantPhotos.refresh();}
  },()=>{chatEl('status').textContent='Se perdió la conexión con el chat.';});
}
// Firestore solo recibe una referencia. No hay una URL pública ni una miniatura en el historial.
const instantPhotos=(()=>{
  let version=0,check=0,busy=false,known=null,seen=new Set();
  const api=(action,data)=>window.Avisos.request(action,data,25000);
  const status=text=>{chatEl('status').textContent=text;};
  function label(el){
    const {id,mine}=el.dataset;
    const expired=seen.has(id)||(known&&known.get(id)!==(mine==='yes'?window._currentUsername:otherUser()));
    el.disabled=expired||mine==='yes';
    el.lastChild.textContent=expired?'Foto no disponible':mine==='yes'?'Foto de una vista':'Ver foto una vez';
  }
  function tile(id,mine){
    const el=Rincon.button('',()=>view(id),'chat-once');
    el.dataset.id=id;el.dataset.mine=mine?'yes':'no';
    el.append(Rincon.node('span','','1'),Rincon.node('b'));label(el);
    return el;
  }
  function update(){chatEl('messages').querySelectorAll('.chat-once').forEach(label);}
  async function refresh(){
    if(!chatOpen||document.hidden||!chatEl('messages').querySelector('.chat-once'))return;
    const ticket=++check;
    try{
      const {photos}=await api('photoList');
      if(ticket!==check)return;
      known=new Map(photos.map(p=>[p.id,p.author]));update();
    }catch{/* Si se corta la conexión, el servidor sigue comprobando el acceso al abrir. */}
  }
  function close(){
    version++;
    const dialog=chatEl('photo');
    chatEl('image').removeAttribute('src');
    if(dialog.open)dialog.close();
    chatEl('confirm').onclick=null;chatEl('confirm').hidden=true;
  }
  function display(text,explanation,src){
    chatEl('caption').textContent=text;
    chatEl('explain').textContent=explanation;
    chatEl('image').src=src;chatEl('photo').showModal();
  }
  async function view(id){
    if(busy||!chatOpen||document.hidden||chatEl('photo').open)return;
    const ticket=++version;
    busy=true;status('Abriendo foto…');
    try{
      const {image}=await api('photoOpen',{id});
      seen.add(id);update();status('');
      if(ticket!==version||!chatOpen||document.hidden)return;
      display('Una sola vista','Al cerrar o salir de la app, la foto desaparecerá.','data:image/jpeg;base64,'+image);
    }catch(e){
      if(e.status===410){seen.add(id);update();status('Esta foto ya se abrió o venció.');}
      else status('No se pudo cargar la foto. Revisa tu conexión.');
    }finally{busy=false;}
  }
  async function compact(file){
    const img=await Stickers.decode(file);
    const c=Rincon.node('canvas'),ctx=c.getContext('2d');
    for(const max of [1280,1024,800,640,480]){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
      const image=c.toDataURL('image/jpeg',max>=1024?.82:.72).split(',')[1];
      if(image&&image.length<=175000)return image;
    }
    throw Error();
  }
  async function preview(input){
    const file=input.files[0];input.value='';
    if(!file||busy||!chatOpen)return;
    const ticket=++version;
    busy=true;status('Preparando foto…');
    try{
      const image=await compact(file);
      status('');
      if(ticket!==version||!chatOpen||document.hidden)return;
      const confirm=chatEl('confirm');
      confirm.hidden=false;confirm.disabled=false;
      confirm.onclick=()=>send(image);
      display('Una sola vista','Se borra al abrirla o después de 24 horas sin abrir. Quien la reciba podrá hacer una captura.','data:image/jpeg;base64,'+image);
    }catch{status('No se pudo preparar esa foto. Elige otra imagen.');}
    finally{busy=false;}
  }
  async function send(image){
    if(busy)return;
    close();busy=true;status('Enviando foto…');
    let id;
    try{
      ({id}=await api('photoSave',{image}));
      known?.set(id,window._currentUsername);check++;
      await writeChat('[foto-unica:'+id+']');
      status('');chatBottom();
    }catch(e){
      if(id)api('photoCancel',{id}).catch(()=>{});
      status(e.status===429?'Ya tienes 30 fotos pendientes de abrir.':'No se pudo enviar la foto. Vuelve a elegirla.');
    }finally{busy=false;}
  }
  function init(){
    chatEl('camera').onclick=()=>{if(!busy)chatEl('take').click();};
    chatEl('library').onclick=()=>{if(!busy)chatEl('pick').click();};
    for(const key of ['take','pick'])chatEl(key).onchange=e=>preview(e.target);
    chatEl('dismiss').onclick=close;
    chatEl('photo').oncancel=e=>{e.preventDefault();close();};
    chatEl('image').oncontextmenu=e=>e.preventDefault();
    window.addEventListener('pagehide',close);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)close();else refresh();});
  }
  return {init,close,refresh,tile};
})();

function markMessagesRead() {
  const me = window._currentUsername || '';
  db.collection('support_chat')
    .where('to', '==', me)
    .where('read', '==', false)
    .get()
    .then(snap => {
      if (snap.empty) return;
      const batch = db.batch();
      snap.docs.forEach(doc => batch.update(doc.ref, { read: true }));
      return batch.commit();
    })
    .catch(err => console.warn('markMessagesRead error:', err));
}

function updateChatBadge() {
  const badge = document.getElementById('chat-badge');
  if (!badge) return;
  if (chatNewCount > 0) {
    badge.textContent = chatNewCount > 9 ? '9+' : String(chatNewCount);
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/* ════════════════════════════════════════════
   DOM READY
════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded',()=>{
  injectSurpriseSection();
  renderSpPin();
  initMemoryGame();
  initSortGame();
  initEmotionalQuiz();

  const style=document.createElement('style');
  style.textContent=`
    .sp-hearts-bg{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:0;border-radius:inherit}
    .sp-hearts-bg span{position:absolute;bottom:-10%;font-size:1.3rem;opacity:0;animation:spHeartFloat 5s ease-in infinite}
    .sp-hearts-bg span:nth-child(1){left:5%;animation-delay:0s;animation-duration:5s}
    .sp-hearts-bg span:nth-child(2){left:15%;animation-delay:.7s;animation-duration:6s}
    .sp-hearts-bg span:nth-child(3){left:28%;animation-delay:1.4s;animation-duration:4.5s}
    .sp-hearts-bg span:nth-child(4){left:42%;animation-delay:.3s;animation-duration:5.5s}
    .sp-hearts-bg span:nth-child(5){left:58%;animation-delay:1s;animation-duration:5s}
    .sp-hearts-bg span:nth-child(6){left:70%;animation-delay:2s;animation-duration:4s}
    .sp-hearts-bg span:nth-child(7){left:83%;animation-delay:.5s;animation-duration:6.5s}
    .sp-hearts-bg span:nth-child(8){left:93%;animation-delay:1.8s;animation-duration:5s}
    @keyframes spHeartFloat{0%{transform:translateY(0) scale(1);opacity:0}10%{opacity:.7}90%{opacity:.4}100%{transform:translateY(-110vh) scale(1.3);opacity:0}}
    .sp-ring-wrap{position:relative;display:flex;align-items:center;justify-content:center;margin:1rem auto .5rem;width:90px;height:90px;z-index:1}
    .sp-ring-pulse{position:absolute;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,rgba(230,49,102,.35),transparent 70%);animation:spPulse 2s ease-out infinite}
    .sp-ring-pulse-2{animation-delay:1s}
    @keyframes spPulse{0%{transform:scale(1);opacity:1}100%{transform:scale(2.2);opacity:0}}
    .sp-icon-ring{position:relative;font-size:3.2rem;z-index:2;animation:spRingBounce 1.6s ease-in-out infinite;display:block;line-height:1}
    @keyframes spRingBounce{0%,100%{transform:translateY(0) rotate(-8deg) scale(1)}30%{transform:translateY(-10px) rotate(8deg) scale(1.1)}60%{transform:translateY(-5px) rotate(-4deg) scale(1.05)}}
    .sp-divider-stars{color:#e63166;letter-spacing:8px;font-size:.75rem;opacity:.6;margin:.5rem 0;z-index:1;position:relative}
    .sp-big-question{font-size:clamp(1.4rem,5vw,2rem);font-family:'Dancing Script',cursive;font-weight:700;text-align:center;line-height:1.3;margin:.8rem 0 1.2rem;z-index:1;position:relative;background:linear-gradient(135deg,#e63166,#ff85a1,#e63166);background-size:200% 200%;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;animation:spGradientShift 3s ease infinite}
    @keyframes spGradientShift{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
    .sp-big-question em{font-style:italic;-webkit-text-fill-color:transparent}
    #surprise-question-phase{position:relative;overflow:hidden}
    .sp-subtitle-q,.sp-title-special,.sp-answer-btns{position:relative;z-index:1}
    .sp-btn-si{animation:spBtnPulse 2.5s ease-in-out infinite}
    @keyframes spBtnPulse{0%,100%{box-shadow:0 0 0 0 rgba(230,49,102,.4)}50%{box-shadow:0 0 0 10px rgba(230,49,102,0)}}
  `;
  document.head.appendChild(style);
});

window.initMemoryGame=initMemoryGame;
window.initSortGame=initSortGame;
window.initEmotionalQuiz=initEmotionalQuiz;

/* ════════════════════════════════════════════
   SECCIÓN LISTA COMPARTIDA
   Colección Firestore: shared_list
   Campos: text, createdBy, createdAt, completed, updatedAt
════════════════════════════════════════════ */

let listaFilter = 'todos';
let listaUnsubscribe = null;

/* Carga y escucha en tiempo real */
window.loadLista = function() {
  const container = document.getElementById('lista-items');
  if (!container) return;

  // Mostrar spinner solo en la primera carga
  if (!listaUnsubscribe) {
    container.innerHTML = `
      <div class="lista-loading">
        <span class="lista-loading-dot"></span>
        <span class="lista-loading-dot"></span>
        <span class="lista-loading-dot"></span>
      </div>`;
  }

  if (listaUnsubscribe) listaUnsubscribe();

  listaUnsubscribe = db.collection('shared_list')
    .orderBy('createdAt', 'desc')
    .onSnapshot(snap => {
      renderListaItems(snap.docs);
    }, err => {
      console.warn('Lista error:', err);
      if (container) container.innerHTML = '<p class="lista-empty">No se pudo cargar la lista 😔</p>';
    });
};

function renderListaItems(docs) {
  const container = document.getElementById('lista-items');
  const counter   = document.getElementById('lista-counter');
  const counterTxt = document.getElementById('lista-counter-txt');
  if (!container) return;

  if (!docs || docs.length === 0) {
    container.innerHTML = '<p class="lista-empty">¡La lista está vacía! Agrega algo bonito ✨</p>';
    if (counter) counter.style.display = 'none';
    return;
  }

  const all       = docs.map(d => ({ id: d.id, ...d.data() }));
  const total     = all.length;
  const completed = all.filter(i => i.completed).length;
  const pending   = total - completed;

  // Filtrar
  const filtered = listaFilter === 'hechos'     ? all.filter(i =>  i.completed)
                 : listaFilter === 'pendientes'  ? all.filter(i => !i.completed)
                 : all;

  if (filtered.length === 0) {
    container.innerHTML = `<p class="lista-empty">${listaFilter === 'hechos' ? 'Ninguno marcado como hecho todavía ✨' : 'Todo hecho 🎉'}</p>`;
  } else {
    container.innerHTML = '';
    filtered.forEach(item => {
      container.appendChild(buildListaItem(item));
    });
  }

  // Contador
  if (counter && counterTxt) {
    counter.style.display = 'block';
    counterTxt.textContent = `${completed} de ${total} completado${total === 1 ? '' : 's'} 💖`;
  }
}

function buildListaItem(item) {
  const wrap = document.createElement('div');
  wrap.className = `lista-item${item.completed ? ' lista-item-done' : ''}`;
  wrap.dataset.id = item.id;

  const byMe = (item.createdBy || '') === (window._currentUsername || '');
  const who  = byMe ? 'ti' : (item.createdBy || '');
  const time = item.createdAt?.toDate
    ? item.createdAt.toDate().toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })
    : '';

  wrap.innerHTML = `
    <button class="lista-check-btn${item.completed ? ' lista-checked' : ''}"
      onclick="toggleListaItem('${item.id}', ${!item.completed})"
      aria-label="${item.completed ? 'Desmarcar' : 'Marcar como hecho'}"
      title="${item.completed ? 'Desmarcar' : 'Marcar como hecho'}">
      ${item.completed ? '<i class="fa-solid fa-circle-check"></i>' : '<i class="fa-regular fa-circle"></i>'}
    </button>
    <div class="lista-item-body">
      <span class="lista-item-text">${escapeListaHtml(item.text || '')}</span>
      <span class="lista-item-meta">${who ? 'por ' + escapeListaHtml(who) : ''}${time ? ' · ' + time : ''}</span>
    </div>
    <button class="lista-delete-btn" onclick="deleteListaItem('${item.id}')" aria-label="Eliminar" title="Eliminar">
      <i class="fa-solid fa-xmark"></i>
    </button>`;

  if(item.completed && window.Recuerdos) window.Recuerdos.decorateTask(wrap,item);
  return wrap;
}

/* Agregar item */
window.addListaItem = async function() {
  const input = document.getElementById('lista-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) {
    showListaStatus('Escribe algo primero ✏️', 'warn');
    return;
  }

  const btn = document.querySelector('.lista-add-btn');
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>'; }

  try {
    await db.collection('shared_list').add({
      text,
      createdBy: window._currentUsername || 'anon',
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      completed: false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    input.value = '';
    showListaStatus('¡Agregado! 🌸', 'ok');
  } catch (err) {
    console.error('addListaItem error:', err);
    showListaStatus('Error al agregar 😔', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-plus"></i>'; }
  }
};

/* Toggle completado */
window.toggleListaItem = async function(id, completed) {
  const itemEl = document.querySelector(`.lista-item[data-id="${id}"]`);
  const title=itemEl?.querySelector('.lista-item-text')?.textContent||'';
  if (itemEl) {
    itemEl.classList.toggle('lista-item-done', completed);
    itemEl.classList.add('lista-item-toggling');
    setTimeout(() => itemEl.classList.remove('lista-item-toggling'), 400);
  }
  try {
    await db.collection('shared_list').doc(id).update({
      completed,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    if(completed && window.Rincon?.current()==='lista')window.Recuerdos?.offer(id,title);
  } catch (err) {
    console.error('toggleListaItem error:', err);
    showListaStatus('Error al actualizar 😔', 'error');
  }
};

/* Eliminar item */
window.deleteListaItem = async function(id) {
  const itemEl = document.querySelector(`.lista-item[data-id="${id}"]`);
  if (itemEl) {
    itemEl.classList.add('lista-item-removing');
    await new Promise(r => setTimeout(r, 280));
  }
  try {
    await db.collection('shared_list').doc(id).delete();
  } catch (err) {
    console.error('deleteListaItem error:', err);
    if (itemEl) itemEl.classList.remove('lista-item-removing');
    showListaStatus('Error al eliminar 😔', 'error');
  }
};

/* Filtrar */
window.filterLista = function(filter, el) {
  listaFilter = filter;
  document.querySelectorAll('.lista-filter-btn').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  if (typeof window.loadLista === 'function') {
    // Ya hay listener activo, re-renderizar con el nuevo filtro
    db.collection('shared_list').orderBy('createdAt', 'desc').get().then(snap => {
      renderListaItems(snap.docs);
    });
  }
};

function showListaStatus(msg, type) {
  const el = document.getElementById('lista-status');
  if (!el) return;
  el.textContent = msg;
  el.className = `lista-status lista-status-${type}`;
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 2500);
}

function escapeListaHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
