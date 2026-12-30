'use strict';
window.Avisos=(()=>{
  const api='https://rincon-avisos.rincon-avisos.workers.dev/v1';
  const {$,node,button,open,modal}=Rincon;
  const labels={
    chat:['Mensajes','chat','chat'],cartas:['Cartas','mail','cartas'],
    dibujos:['Dibujitos','brush','dibujos'],
    fotos:['Fotos nuevas','photos','album'],favoritos:['Me gusta en fotos','heart','album'],
    capsulas:['Cápsulas desbloqueadas','time','capsula'],aniversario:['Cada 26 a las 19:00','calendar','fechas']
  };
  const defaults=()=>Object.fromEntries(Object.keys(labels).map(k=>[k,true]));
  const storage='rincon:avisos:v1';
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const install=apple&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches;
  const supported=window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  let owner='',active=false,prefs=defaults(),busy=false,pending='',installed=false;
  let upcoming=[];
  const sent=new Set();
  function read(){
    try{return JSON.parse(localStorage.getItem(storage))||{};}catch{return {};}
  }
  function remember(){
    try{localStorage.setItem(storage,JSON.stringify({owner,active,prefs}));}catch{}
  }
  async function request(action,values={},timeout=12000){
    const user=window.auth.currentUser;
    if(!user||user.uid!==window._currentUser?.uid)throw Error('Vuelve a iniciar sesión.');
    const token=await user.getIdToken();
    if(!token||user.uid!==window.auth.currentUser?.uid)throw Error('Vuelve a iniciar sesión.');
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeout);
    try{
      const response=await fetch(api,{
        method:'POST',redirect:'error',cache:'no-store',credentials:'omit',signal:ctrl.signal,keepalive:!['drawSend','photoSave'].includes(action),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({action,...values})
      });
      if(!response.ok)throw Object.assign(Error('No se pudo conectar.'),{status:response.status});
      return await response.json();
    }finally{clearTimeout(timer);}
  }
  // Una entrega fallida nunca bloquea el chat, las fotos ni las cartas.
  function event(kind,id){
    if(!id)return;
    const key=kind+'/'+id;
    if(sent.has(key))return;
    sent.add(key);
    request('event',{kind,id}).catch(e=>{
      if(e.status===403||e.status===401){sent.delete(key);return;}
      setTimeout(()=>request('event',{kind,id}).catch(()=>sent.delete(key)),3000);
    });
  }
  function capsules(list){
    upcoming=list.filter(item=>item.unlock?.toMillis?.()>Date.now()).map(item=>item.id);
    if(active&&prefs.capsulas)upcoming.forEach(id=>event('capsulas',id));
  }
  function timeout(p,ms){
    let timer;
    return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo agotado')),ms);})])
      .finally(()=>clearTimeout(timer));
  }
  function registration(){return timeout(navigator.serviceWorker.ready,9000);}
  const current=async()=> (await registration()).pushManager.getSubscription();
  async function sync(){
    const sub=await current();
    if(!sub||Notification.permission!=='granted'){active=false;remember();return;}
    await request('save',{subscription:sub,prefs});
    if(prefs.capsulas)upcoming.forEach(id=>event('capsulas',id));
  }
  async function enable(){
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted')return 'Hace falta tu permiso para enviar avisos.';
    const [reg,{key}]=await Promise.all([registration(),request('key')]);
    const raw=key.replace(/-/g,'+').replace(/_/g,'/');
    const applicationServerKey=Uint8Array.from(atob(raw+'='.repeat((4-raw.length%4)%4)),c=>c.charCodeAt(0));
    let sub=await reg.pushManager.getSubscription();
    const oldKey=sub?.options?.applicationServerKey;
    if(sub&&oldKey&&String(new Uint8Array(oldKey))!==String(applicationServerKey)){await sub.unsubscribe();sub=null;}
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
    try{await request('save',{subscription:sub,prefs});}
    catch(e){await sub.unsubscribe().catch(()=>{});throw e;}
    active=true;remember();
    if(prefs.capsulas)upcoming.forEach(id=>event('capsulas',id));
    return '¡Listo! Puedes probar cómo te llegará el aviso.';
  }
  async function disable(){
    const sub=await current();
    if(sub){
      const done=await Promise.allSettled([request('disable',{subscription:sub},3500),sub.unsubscribe()]);
      if(done[0].status==='rejected'&&!done[1].value)throw Error('No se pudo desconectar.');
    }
    active=false;remember();
    return 'Avisos desactivados en este dispositivo.';
  }
  async function logout(){
    installed=false;pending='';resumeId++;
    if(!supported)return;
    await timeout(disable(),4200).catch(()=>{});
    try{localStorage.removeItem(storage);}catch{}
  }
  async function test(){
    const sub=await current();
    if(!sub)throw Object.assign(Error(),{status:410});
    await request('test',{subscription:sub});
    return 'Prueba enviada a este dispositivo.';
  }
  async function run(action){
    if(busy)return;
    busy=true;
    const status=$('rc-push-status');
    if(status)status.textContent='Un momento…';
    let message;
    try{message=await action();}
    catch(e){
      if(e.status===410||e.status===404){active=false;remember();message='Vuelve a activar los avisos para renovar el permiso.';}
      else if(e.status===429)message='Espera unos segundos antes de volver a probar.';
      else if(e.status===401)message='Tu sesión venció. Vuelve a iniciar sesión.';
      else message='No se pudo completar. Revisa tu conexión y vuelve a intentarlo.';
    }finally{busy=false;}
    if(modal.open&&status?.isConnected)settings(message);
  }
  function settings(message=''){
    const panel=node('div','rc-push');
    const text=node('p','rc-note','Tú eliges qué recibir en este dispositivo. El texto de sus mensajes y cartas queda dentro de la app.');
    const status=node('p','rc-push-status',message);status.id='rc-push-status';status.setAttribute('role','status');
    if(install){
      text.textContent='En tu iPhone, abre esta página en Safari y toca Compartir → Agregar a inicio. Abre el ícono y vuelve a Más → Notificaciones para activarlas. Necesitas iOS 16.4 o posterior.';
    }else if(!supported)text.textContent='Este navegador no admite avisos en segundo plano. Prueba con una versión reciente de Safari o Chrome.';
    else if(Notification.permission==='denied')text.textContent=apple?'Permite los avisos en Ajustes → Notificaciones → Cartas Nupi y vuelve aquí.':'Permite las notificaciones en los ajustes de este sitio y vuelve aquí.';
    panel.append(text);
    if(!install&&supported&&Notification.permission!=='denied'){
      const fieldset=node('fieldset','rc-push-list');
      for(const [key,[title,glyph]] of Object.entries(labels)){
        const label=node('label','rc-push-row');
        const input=node('input');input.type='checkbox';input.checked=prefs[key];input.setAttribute('role','switch');
        input.onchange=()=>{
          if(busy){input.checked=prefs[key];return;}
          fieldset.disabled=true;
          run(async()=>{
            const next={...prefs,[key]:input.checked};
            if(active){
              const sub=await current();
              if(!sub)throw Object.assign(Error(),{status:410});
              await request('save',{subscription:sub,prefs:next});
            }
            prefs=next;remember();
            if(active&&prefs.capsulas)upcoming.forEach(id=>event('capsulas',id));
            return active?'Preferencias guardadas.':'Pulsa «Activar notificaciones» para empezar.';
          });
        };
        label.append(Rincon.icon(glyph),node('span','',title),input);fieldset.append(label);
      }
      panel.append(fieldset);
      if(active)panel.append(button('Enviar prueba a este dispositivo',()=>run(test),'rc-primary'),button('Desactivar en este dispositivo',()=>run(disable)));
      else panel.append(button('Activar notificaciones',()=>run(enable),'rc-primary'));
    }
    panel.append(status);
    open('Notificaciones',panel);
  }
  $('rc-avisos').onclick=()=>settings();
  function navigate(){
    if(!pending||!installed||!document.body.classList.contains('rc-home'))return;
    const dest=pending;pending='';
    if(modal.open)modal.close();
    if(dest==='chat'){window.openRinconChat();return;}
    if($('chat-widget')?.classList.contains('chat-widget-open'))window.toggleChat();
    if(dest==='prueba'){Rincon.show('mas');settings();return;}
    if(dest==='album')window.loadDynamicAlbum?.().catch(()=>{});
    Rincon.show(dest);
    if(dest==='dibujos')document.dispatchEvent(new Event('rincon:dibujo-recibido'));
  }
  function received(kind){
    resumeId++;
    pending=Object.hasOwn(labels,kind)?labels[kind][2]:kind==='prueba'?'prueba':'inicio';
    navigate();
  }
  // iOS puede reactivar el icono sin navegar a una URL nueva. Solo la app
  // instalada y autenticada consume el toque, una vez y durante 25 segundos.
  let resumeId=0;
  async function resumeWidget(){
    if(!installed||document.hidden||pending||!owner||!document.body.classList.contains('rc-home'))return;
    if(!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches)return;
    const uid=owner,id=++resumeId;
    try{
      const result=await request('drawResume',{},5000);
      if(result.open&&id===resumeId&&installed&&!document.hidden&&uid===owner&&
         uid===window.auth?.currentUser?.uid&&document.body.classList.contains('rc-home'))received('dibujos');
    }catch{ /* Sin conexión se conserva la vista actual. */ }
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)resumeId++;
    else resumeWidget();
  });
  // Una interacción nueva tiene prioridad sobre una respuesta tardía.
  for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>resumeId++,true);
  document.addEventListener('rincon:tab',()=>{if(pending)queueMicrotask(navigate);});
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data?.type==='RINCON_OPEN')received(e.data.kind);
    if(e.data?.type==='OPEN_CHAT')received('chat');
  });
  async function start(){
    owner=window._currentUser.uid;
    installed=true;
    const hash=location.hash;
    if(hash.startsWith('#aviso-')||hash==='#chat'){
      history.replaceState(null,'',location.pathname+location.search);
      received(hash==='#chat'?'chat':hash.slice(7));
    }else if(pending)navigate();
    else resumeWidget();
    if(!supported||install)return;
    const previous=read();
    if(previous.owner!==owner){
      try{const sub=await current();if(sub)await sub.unsubscribe();}catch{}
      return;
    }
    prefs={...defaults(),dibujos:!previous.active,...previous.prefs};active=previous.active&&Notification.permission==='granted';
    if(active)sync().catch(()=>{});
  }
  window.addEventListener('hashchange',()=>{
    if(installed&&location.hash==='#aviso-dibujos'){
      history.replaceState(null,'',location.pathname+location.search);
      received('dibujos');
    }
  });
  return {start,event,capsules,logout,request};
})();
