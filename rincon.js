'use strict';
window.Rincon = (() => {
  const $ = id => document.getElementById(id);
  function node(tag, cls, label) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (label != null) el.textContent = label;
    return el;
  }
  const paths = {
    brush:'M9 12 19 2a2 2 0 0 1 3 3L12 15M9 12l3 3c0 5-4 7-10 6 3-2 1-9 7-9Z',
    bell:'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8ZM10 21a3 3 0 0 0 4 0M12 2v1',
    moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    chat:'M21.5 11.3c0 4.8-4.2 8.3-9.5 8.3-1.3 0-2.5-.2-3.6-.6L3 21l1.3-5a7.5 7.5 0 0 1-1.8-4.7C2.5 6.7 6.7 3 12 3s9.5 3.7 9.5 8.3Z',
    heart:'M12 21 3.4 12.4a5.8 5.8 0 1 1 8.2-8.2l.4.5.4-.5a5.8 5.8 0 1 1 8.2 8.2Z',
    mail:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 6l9 7 9-7',
    photos:'M6 6h15v14H6zM3 16V3h14M6 16l5-4 5 4 2-2 3 3M17 10a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    check:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM7.5 12l3 3 6-6',
    calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 2v5m10-5v5M3 10h18',
    time:'M5 2h14M5 22h14M6 2v3c0 4 6 6 6 7s-6 3-6 7v3M18 2v3c0 4-6 6-6 7s6 3 6 7v3',
    home:'M2 10 12 2l10 8M4 9v12h6v-7h4v7h6V9',
    more:'M5 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0M21 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
    back:'M15 4l-8 8 8 8',add:'M12 4v16M4 12h16',close:'M5 5l14 14M5 19 19 5',
    edit:'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',
    music:'M9 17V5l12-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
  };
  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','rc-icon');
    const p=document.createElementNS(svg.namespaceURI,'path');
    p.setAttribute('d',paths[id]);svg.append(p);return svg;
  }
  document.querySelectorAll('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
  function button(label,action,cls='rc-simple',glyph) {
    const el=node('button',cls,label);
    el.type='button';el.onclick=action;
    if(glyph) el.prepend(icon(glyph));
    return el;
  }
  const modal=$('rc-modal'), body=$('rc-body');
  function open(title,...contents) {
    $('rc-modal-title').textContent=title;
    $('rc-feedback').textContent='';
    body.replaceChildren(...contents);
    if(!modal.open) modal.showModal();
    modal.scrollTop=0;
  }
  modal.onclose=()=>{if(!modal.open)body.replaceChildren();};
  let timer;
  function notify(message) {
    if(modal.open){$('rc-feedback').textContent=message;return;}
    const box=$('rc-alert');box.textContent=message;box.hidden=false;
    clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,6000);
  }
  function night(active) {
    document.documentElement.classList.toggle('rc-night',active);
    $('rc-theme').replaceChildren(icon(active?'sun':'moon'));
    $('rc-theme').setAttribute('aria-pressed',String(active));
    document.querySelector('meta[name="theme-color"]').content=active?'#1e192e':'#fff5f7';
  }
  let choice=null;
  try{choice=localStorage.getItem('rincon-tema');}catch{}
  night(choice==='night');
  $('rc-theme').onclick=()=>{
    const active=!document.documentElement.classList.contains('rc-night');
    night(active);try{localStorage.setItem('rincon-tema',active?'night':'day');}catch{}
  };
  function tick() {
    const [years,months,days,h,m,s]=Tiempo.elapsed();
    const nouns=[years+' año'+(years===1?'':'s'),months+(months===1?' mes':' meses'),days+' día'+(days===1?'':'s')];
    const date=nouns.slice(years?0:1).join(' · ');
    if($('rc-elapsed').textContent!==date) $('rc-elapsed').textContent=date;
    $('rc-clock').textContent=Tiempo.pad(h)+' h   '+Tiempo.pad(m)+' min   '+Tiempo.pad(s)+' s';
  }
  const labels={inicio:'Portada',album:'Galería',mapa:'Mapa de recuerdos',lista:'Lista de cositas',
    fechas:'Nuestras fechas',capsula:'Cápsula del tiempo',mas:'Más',carta:'Mi carta',cartas:'Cartas',panel:'Panel',dibujos:'Dibujitos'};
  let tab='inicio', interval;
  function show(target) {
    if(!Object.hasOwn(labels,target))return;
    tab=target;
    const main=$('letter-screen');
    for(const name of Object.keys(labels)){
      const el=$('tab-'+name);
      el.style.removeProperty('display');
      el.hidden=target!==name;
    }
    main.dataset.section=target;
    $('rc-title').textContent=labels[target];
    $('rc-pair').hidden=target!=='inicio';
    $('rc-back').hidden=target==='inicio';
    $('rc-add').hidden=target!=='album';
    $('rc-chat').hidden=target!=='inicio';
    $('rc-theme').hidden=target==='album';
    $('rc-edit').hidden=!window._currentUser||!isNatitoUser();
    const selected=({carta:'inicio',capsula:'mas',fechas:'mas',panel:'mas',dibujos:'mas'})[target]||target;
    document.querySelectorAll('.rc-bottom button').forEach(el=>{
      if(el.dataset.tab===selected)el.setAttribute('aria-current','page');
      else el.removeAttribute('aria-current');
    });
    $('music-player').style.display='none';
    $('rc-music').setAttribute('aria-expanded','false');
    if(target==='carta')initScrollReveal();
    if(target==='lista')window.loadLista();
    if(target==='inicio')tick();
    if(target==='album')initAlbumAnimations();
    window.scrollTo(0,0);main.scrollTop=0;
    document.dispatchEvent(new CustomEvent('rincon:tab',{detail:target}));
  }
  document.querySelectorAll('#letter-screen [data-tab]').forEach(b=>b.onclick=()=>show(b.dataset.tab));
  $('rc-music').onclick=()=>{
    const player=$('music-player');const on=player.style.display!=='block';
    player.style.display=on?'block':'none';
    $('rc-music').setAttribute('aria-expanded',String(on));
  };
  $('rc-music-close').onclick=e=>{
    e.stopPropagation();$('music-player').style.display='none';
    $('rc-music').setAttribute('aria-expanded','false');
    if(document.body.classList.contains('rc-home'))$('rc-music').focus();
    else $('music-float-btn').style.display='block';
  };
  // La preferencia pertenece a la cuenta autenticada en este dispositivo.
  // Solo se registra al salir de la carta final, nunca desde una vista previa.
  function menu(action) {
    const uid=window.auth?.currentUser?.uid;
    if(!uid || uid!==window._currentUser?.uid)return false;
    const key='rincon:portada:'+uid;
    for(const storage of ['localStorage','sessionStorage']){
      try {
        const store=window[storage];
        if(action==='remember')store.setItem(key,'1');
        if(action==='replay')store.removeItem(key);
        return store.getItem(key)==='1';
      }catch { /* Algunas sesiones privadas restringen el almacenamiento. */ }
    }
    return false;
  }
  function restore() {
    if('scrollRestoration' in history)history.scrollRestoration='manual';
    document.body.classList.remove('rc-starting');
    $('rc-opening').hidden=true;
    showScreen(menu('read')?'letter-screen':'welcome-screen');
  }
  function enter() {
    if(!window._editorPreview)menu('remember');
    showScreen('letter-screen');
  }
  $('rc-again').onclick=()=>{
    menu('replay');
    location.reload();
  };
  function stage(id) {
    const main=id==='letter-screen';
    document.body.classList.toggle('rc-home',main);
    const editorSlot=$(id).querySelector('[data-editor-slot]') || document.body;
    editorSlot.append($('natito-edit-btn'));
    const badge=$('chat-badge');
    if(badge)$(main?'rc-chat':'chat-float-btn').append(badge);
    clearInterval(interval);
    if(main) {
      show('inicio');
      interval=setInterval(()=>{if(tab==='inicio'&&!document.hidden)tick();},1000);
    }
    const steps=['questions','memory','sort','equiz','cards','puzzle','story','final-letter'];
    const i=steps.findIndex(s=>s+'-screen'===id);
    const bar=$('rc-journey');bar.hidden=i<0;
    if(i>=0){
      bar.textContent='Etapa '+(i+1)+' de '+steps.length;
      bar.style.setProperty('--done',((i+1)/steps.length*100)+'%');
      bar.getAnimations().forEach(a=>a.cancel());
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        bar.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:350});
    }
  }
  return {$,node,button,open,modal,body,icon,notify,show,stage,restore,enter,current:()=>tab};
})();
