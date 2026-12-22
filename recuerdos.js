'use strict';
window.Recuerdos = (() => {
  const {$,node,button,open,modal,body,notify,show,current}=Rincon;
  const data={likes:[],comments:[],dates:[],places:[],capsules:[],tasks:[]};
  const col=key=>window.db.collection('rincon_'+key);
  const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
  const photoNodes=()=>Array.from($('album-grid').querySelectorAll('.album-item'));
  const photoFor=id=>photoNodes().find(el=>el.dataset.photoId===id);
  const titleOf=el=>el?.querySelector('.album-caption')?.textContent.trim()||el?.dataset.caption||'Un recuerdo';
  const imageOf=el=>el?.querySelector('img')?.getAttribute('src');
  const shortDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:Tiempo.zone});
  const author=()=>window._currentUsername;
  let onlyFavs=false,activePhoto=null, pendingTask=null,map,markers;
  const stops=[], failed=new Set();
  const info=node('p');info.id='rc-gallery-info';$('album-grid').before(info);
  function feedback(err) {
    notify(err?.code==='permission-denied'?'No tienes permiso para guardar aquí. Revisa las reglas de Firebase.':
      err?.code?'No se pudo guardar. Revisa la conexión y vuelve a intentar.':err.message||'Vuelve a intentarlo.');
  }
  function connect(user){
    stops.splice(0).forEach(fn=>fn());
    Object.keys(data).forEach(key=>{
      data[key]=[];
      stops.push(col(key).onSnapshot(snap=>{
        if(window.auth.currentUser?.uid!==user.uid)return;
        failed.delete(key);
        data[key]=snap.docs.map(d=>({...d.data(),id:d.id}));
        if(key==='dates')renderDates();
        if(key==='places')renderPlaces();
        if(key==='capsules'){renderLetters();window.Avisos?.capsules(data.capsules);}
        if(key==='likes')updateHearts();
        if(key==='tasks')updateTasks();
        if(key==='likes'||key==='comments')refresh();
        status();
      },()=>{failed.add(key);status();}));
    });
  }
  function status(){
    info.textContent=failed.has('likes')||failed.has('comments')?'Las reacciones no están disponibles. Revisa la conexión y los permisos.':'';
    info.hidden=!info.textContent;
    for(const [tab,key] of Object.entries({mapa:'places',fechas:'dates',capsula:'capsules',lista:'tasks'})){
      const root=$('tab-'+tab);
      let note=root.querySelector('.rc-sync');
      if(!note){note=node('p','rc-note rc-sync');root.prepend(note);}
      note.textContent='No se pudo conectar esta sección con Firebase.';
      note.hidden=!failed.has(key);
    }
  }
  function field(form,label,type,value='',max=90){
    const wrap=node('label','',label+' ');
    const input=node(type==='textarea'?'textarea':type==='select'?'select':'input');
    if(input.tagName==='INPUT')input.type=type;
    input.value=value;
    if(type==='checkbox')input.checked=!!value;
    else if(type!=='select')input.required=true;
    if(type==='textarea'||type==='text')input.maxLength=max;
    wrap.append(input);form.append(wrap);return input;
  }
  function clean(input){
    const v=input.value.trim();
    if(!v)throw Error('Completa el texto antes de guardar.');
    return v;
  }
  function submit(form,label,save){
    const btn=node('button','rc-primary',label);btn.type='submit';form.append(btn);
    form.onsubmit=async e=>{
      e.preventDefault();if(btn.disabled)return;
      btn.disabled=true;$('rc-feedback').textContent='';
      try{await save();if(body.contains(form))modal.close();}
      catch(err){feedback(err);}finally{btn.disabled=false;}
    };
  }
  function removeButton(form,ref){
    form.append(button('Eliminar',async()=>{
      if(!confirm('¿Eliminar este registro para los dos?'))return;
      try{await ref.delete();modal.close();}catch(err){feedback(err);}
    },'rc-simple rc-del'));
  }
  // Cartas compartidas. El álbum, las cápsulas y la dedicatoria final son independientes.
  const posts=$('rc-posts'), postStatus=$('rc-post-count'), search=$('rc-search-letters');
  let letters=[], letterError=false;
  const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function setLetters(items){
    letterError=items===null;
    letters=(items||[]).map(letter=>{
      const temp=node('div');
      temp.innerHTML=letter.html;
      temp.querySelectorAll('p,div,br,li,blockquote').forEach(el=>el.after(' '));
      const text=temp.textContent.replace(/\s+/g,' ').trim();
      return {...letter,text,search:fold([letter.author,letter.title,text].join(' '))};
    });
    renderPosts();
  }
  // Las cartas comparten las reglas de reacciones, con un prefijo distinto del álbum.
  const sendingHearts=new Set();
  function updateHearts(){
    document.querySelectorAll('[data-rc-heart]').forEach(btn=>{
      const id=btn.dataset.rcHeart;
      const names=new Set(data.likes.filter(x=>x.photo===id).map(x=>x.by));
      const liked=names.has(author());
      btn.setAttribute('aria-pressed',String(liked));
      btn.setAttribute('aria-label',(liked?'Quitar mi Me gusta':'Me gusta')+' · '+btn.dataset.title+' · '+names.size);
      btn.disabled=sendingHearts.has(id);
      btn.lastElementChild.textContent=String(names.size);
    });
  }
  function letterHeart(letter){
    const key='carta-'+letter.id;
    const btn=button('',async()=>{
      if(sendingHearts.has(key))return;
      sendingHearts.add(key);updateHearts();
      try{
        const ref=col('likes').doc(key+'_'+author());
        if(data.likes.some(x=>x.photo===key&&x.by===author()))await ref.delete();
        else await ref.set({photo:key,by:author()});
      }catch(e){feedback(e);}finally{sendingHearts.delete(key);updateHearts();}
    },'rc-letter-heart','heart');
    btn.dataset.rcHeart=key;
    btn.dataset.title=letter.title;
    btn.append(node('span','','0'));
    return btn;
  }
  function letterMeta(letter){
    const line=node('span','rc-post-meta');
    const authorName=letter.author==='natito'?'Natito':letter.author==='snupi'?'Snupi':letter.author;
    const by=node('span','rc-by',authorName);
    const pic=node('span',letter.author==='natito'?'rc-frog-pic':'rc-snupi-pic');
    pic.setAttribute('aria-hidden','true');by.append(pic);
    if(letter.date){
      const date=node('time','',letter.date.toLocaleDateString('es-CL',{day:'numeric',month:'short',year:'numeric',timeZone:Tiempo.zone}));
      date.dateTime=letter.date.toISOString();line.append(date);
    }
    line.append(by);return line;
  }
  function readPost(letter,group){
    const text=node('div','rc-post-body dyn-card-texto');
    text.innerHTML=letter.html;
    const turn=node('div','rc-post-turn');
    const i=group.indexOf(letter);
    if(i>0)turn.append(button('← Anterior',()=>readPost(group[i-1],group)));
    if(i+1<group.length)turn.append(button('Siguiente →',()=>readPost(group[i+1],group)));
    const head=node('div','rc-letter-info');head.append(letterMeta(letter),letterHeart(letter));
    open(letter.title,head,text,turn);updateHearts();
  }
  function renderPosts(){
    posts.replaceChildren();
    if(letterError){
      postStatus.textContent='No pudimos cargar las cartas.';
      posts.append(button('Reintentar',()=>window.loadDynamicCartas()));return;
    }
    const q=fold(search.value.trim());
    const group=letters.filter(letter=>letter.search.includes(q));
    postStatus.textContent=group.length===1?'1 carta':group.length+' cartas';
    if(!group.length){
      postStatus.textContent=q?'No hay cartas con esas palabras.':'Aquí quedarán las cartitas que se escriban.';
      if(q)posts.append(button('Ver todas',()=>{search.value='';renderPosts();}));
    }
    for(const letter of group){
      const wrap=node('article','rc-letter-wrap');
      const card=button('',()=>readPost(letter,group),'rc-post');
      const more=node('span','rc-post-link','Leer carta');more.append(Rincon.icon('back'));
      card.append(letterMeta(letter),node('strong','',letter.title),node('span','rc-post-preview',letter.text.slice(0,240)),more);
      wrap.append(card,letterHeart(letter));posts.append(wrap);
    }
    updateHearts();
  }
  search.oninput=renderPosts;
  $('rc-write-letter').onclick=()=>{
    const form=node('form','rc-post-compose');
    const title=field(form,'Título','text','',60);
    const text=field(form,'Tu carta','textarea','',1000);
    title.placeholder='Para mi persona favorita';
    text.placeholder='Hoy quería decirte…';
    submit(form,'Enviar carta',async()=>{
      await window.saveSharedLetter(clean(title),clean(text));
      search.value='';renderPosts();
    });
    open('Escribir carta',form);
  };
  function photoPicker(form,chosen,required=false){
    const input=field(form,'Foto del álbum','select');
    input.append(new Option(required?'Selecciona una foto':'Sin foto',''));
    for(const el of photoNodes()) input.append(new Option(titleOf(el),el.dataset.photoId));
    input.value=chosen||'';input.required=required;
    const img=node('img','rc-photo');img.alt='Vista previa';form.append(img);
    input.onchange=()=>{const src=imageOf(photoFor(input.value));img.hidden=!src;if(src)img.src=src;};
    input.onchange();return input;
  }
  function entry(title,detail,action,photoId){
    const item=button('',action,'rc-entry');
    const src=imageOf(photoFor(photoId));
    if(src){const img=node('img');img.alt='';img.src=src;item.append(img);}
    const text=node('span','',title);
    text.append(node('small','',detail));item.append(text);
    return item;
  }
  const socialInfo=id=>({
    likes:data.likes.filter(x=>x.photo===id),
    comments:data.comments.filter(x=>x.photo===id).sort((a,b)=>(a.at?.toMillis()??Infinity)-(b.at?.toMillis()??Infinity))
  });
  function social(el){
    const id=el.dataset.photoId;
    const {likes,comments}=socialInfo(id);
    const liked=likes.some(x=>x.by===author());
    const bar=node('div','rc-social');
    const love=button(String(likes.length),async e=>{
      e.stopPropagation();love.disabled=true;
      try{
        const ref=col('likes').doc(id+'_'+author());
        if(liked)await ref.delete();
        else {await ref.set({photo:id,by:author()});window.Avisos?.event('favoritos',ref.id);}
      }catch(err){feedback(err);}finally{love.disabled=false;}
    },'rc-like','heart');
    love.setAttribute('aria-label',(liked?'Quitar de favoritas':'Marcar como favorita')+' · '+titleOf(el));
    love.setAttribute('aria-pressed',String(liked));
    const talk=button(String(comments.length),e=>{
      e.stopPropagation();
      if(!modal.open)openPhoto(el);
      $('rc-comment-input')?.focus();
    },'rc-talk','chat');
    talk.setAttribute('aria-label','Comentar · '+titleOf(el));
    bar.append(love,talk);return bar;
  }
  function refresh(){
    const photos=photoNodes();
    for(const el of photos){
      if(!el.dataset.photoId)el.dataset.photoId='base-'+imageOf(el).split('/').pop().split('.')[0];
      el.onclick=null;
      const frame=el.querySelector('.album-frame');
      frame.tabIndex=0;frame.setAttribute('role','button');frame.setAttribute('aria-label',titleOf(el));
      frame.onclick=()=>openPhoto(el);
      frame.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPhoto(el);}};
      const old=el.querySelector('.rc-social');
      const bar=social(el);
      if(old)old.replaceWith(bar);else el.append(bar);
      el.hidden=onlyFavs&&!socialInfo(el.dataset.photoId).likes.some(x=>x.by===author());
      el.classList.add('revealed');
    }
    $('rc-empty').hidden=!onlyFavs||photos.some(el=>!el.hidden);
    if(activePhoto&&modal.open&&$('rc-comments'))renderConversation();
    if(current()==='mapa')renderPlaces();
    if(current()==='inicio')cover();
  }
  function filter(value){
    onlyFavs=value;
    $('rc-all').setAttribute('aria-pressed',String(!value));
    $('rc-favs').setAttribute('aria-pressed',String(value));
    refresh();
  }
  $('rc-all').onclick=()=>filter(false);
  $('rc-favs').onclick=()=>filter(true);
  function renderConversation(){
    const box=$('rc-comments');if(!box||!activePhoto)return;
    $('rc-reactions').replaceChildren(social(activePhoto));
    const comments=socialInfo(activePhoto.dataset.photoId).comments;
    box.replaceChildren();
    if(!comments.length)box.append(node('p','rc-note','Deja el primer comentario.'));
    for(const comment of comments){
      const item=node('div','rc-comment');
      item.append(node('b','',comment.by==='natito'?'Natito':'Snupi'),document.createTextNode(comment.text));
      if(comment.by===author())item.append(button('Borrar',async()=>{
        if(!confirm('¿Borrar tu comentario?'))return;
        try{await col('comments').doc(comment.id).delete();}catch(err){feedback(err);}
      },'rc-task'));
      box.append(item);
    }
  }
  function movePhoto(delta){
    const a=photoNodes().filter(el=>!el.hidden);
    if(a.length)openPhoto(a[(a.indexOf(activePhoto)+delta+a.length)%a.length]);
  }
  function openPhoto(el){
    activePhoto=el;
    const id=el.dataset.photoId;
    const img=node('img','rc-photo');img.src=imageOf(el);img.alt=titleOf(el);
    const tool=node('div','rc-picker');
    const prev=button('',()=>movePhoto(-1),'rc-prev','back');
    const next=button('',()=>movePhoto(1),'rc-next','back');
    prev.setAttribute('aria-label','Anterior');next.setAttribute('aria-label','Siguiente');
    prev.hidden=next.hidden=photoNodes().filter(it=>!it.hidden).length<2;
    img.onclick=()=>img.classList.toggle('rc-full');
    tool.append(prev,img,next);
    const reactions=node('div');reactions.id='rc-reactions';
    const comments=node('div');comments.id='rc-comments';
    const form=node('form','rc-write'),input=node('input');
    input.type='text';input.id='rc-comment-input';input.maxLength=500;input.required=true;
    input.placeholder='Escribe un comentario…';input.setAttribute('aria-label','Comentario');
    const send=node('button','rc-primary','Enviar');form.append(input,send);
    form.onsubmit=async e=>{
      e.preventDefault();if(!input.value.trim()||send.disabled)return;
      send.disabled=true;
      try{await col('comments').add({photo:id,text:clean(input),by:author(),at:stamp()});input.value='';}
      catch(err){feedback(err);}finally{send.disabled=false;}
    };
    const controls=node('div','rc-tools');
    if(!coverList.length) controls.append(button('Usar de portada',()=>{
      try{localStorage.setItem('portada-'+author(),id);}catch{}
      $('rc-cover-img').src=imageOf(el);modal.close();show('inicio');
    }));
    controls.append(button('Añadir al mapa',()=>{modal.close();selectedPhoto=id;show('mapa');startPin();}));
    const heading=node('h3','rc-subhead','Comentarios');
    const more=node('details','rc-extra');
    more.append(node('summary','','Opciones de la foto'),controls);
    open(titleOf(el),tool,reactions,more,heading,comments,form);
    renderConversation();
  }
  modal.addEventListener('keydown',e=>{
    if(!activePhoto||e.target.tagName==='INPUT')return;
    if(e.key==='ArrowLeft')movePhoto(-1);
    if(e.key==='ArrowRight')movePhoto(1);
  });
  modal.addEventListener('close',()=>{if(!modal.open)activePhoto=null;});
  const coverImage=$('rc-cover-img'), originalCover=coverImage.src, rotate=$('rc-rotate');
  let coverList=[], coverDelay=5000, coverIndex=0, paused=false, coverTimer, coverRun=0;
  const onCover=()=>document.body.classList.contains('rc-home') && current()==='inicio' && !document.hidden;
  function setCover({fotos,segundos}) {
    if(JSON.stringify(coverList)===JSON.stringify(fotos) && coverDelay===segundos*1000)return;
    coverList=fotos;
    coverDelay=segundos*1000;
    coverIndex=0;
    paused=false;
    cover();
  }
  function cover(){
    clearTimeout(coverTimer);
    const run=++coverRun;
    rotate.hidden=coverList.length<2;
    rotate.setAttribute('aria-label',paused?'Reanudar fotos de portada':'Pausar fotos de portada');
    rotate.setAttribute('aria-pressed',String(paused));
    if(!onCover())return;
    if(!coverList.length){
      let personal;
      try{ personal=imageOf(photoFor(localStorage.getItem('portada-'+author()))); }catch{}
      const src=personal || originalCover;
      if(coverImage.getAttribute('src')!==src)coverImage.src=src;
      return;
    }
    function advance(){
      if(!paused && coverList.length>1 && run===coverRun && onCover()){
        coverTimer=setTimeout(()=>{
          coverIndex=(coverIndex+1)%coverList.length;
          cover();
        },coverDelay);
      }
    }
    // Conservar la foto visible mientras carga la siguiente. Saltar enlaces rotos.
    function display(attempt){
      const src=coverList[coverIndex];
      if(coverImage.src===src && coverImage.naturalWidth){ advance();return; }
      const next=new Image();
      next.onload=()=>{
        if(run!==coverRun || !onCover())return;
        if(coverImage.naturalWidth && coverImage.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches){
          const old=coverImage.cloneNode(false);
          old.removeAttribute('id');
          coverImage.after(old);
          old.animate([{opacity:1},{opacity:0}],{duration:700,easing:'ease-in-out',fill:'forwards'})
            .finished.then(()=>old.remove(),()=>old.remove());
        }
        coverImage.src=src;
        advance();
      };
      next.onerror=()=>{
        if(run!==coverRun || !onCover())return;
        coverIndex=(coverIndex+1)%coverList.length;
        if(attempt+1<coverList.length)display(attempt+1);
        else {coverImage.src=originalCover;rotate.hidden=true;}
      };
      next.src=src;
    }
    display(0);
  }
  rotate.onclick=()=>{paused=!paused;cover();};
  document.addEventListener('visibilitychange',cover);
  function upload(task){
    pendingTask=task||null;
    modal.close();show('panel');
    const desc=$('photo-upload-desc');
    if(!desc.value && task)desc.value=task.title.slice(0,80);
    let chosen=$('rc-chosen');
    if(!chosen){chosen=node('p');chosen.id='rc-chosen';desc.after(chosen);}
    chosen.textContent=task?'Se asociará a «'+task.title+'».':'';
    if(task)chosen.append(button('Desvincular panorama',()=>{pendingTask=null;chosen.replaceChildren();}));
    document.querySelector('.photo-upload-section').scrollIntoView({block:'center'});
  }
  $('rc-add').onclick=()=>upload();
  function uploaded(id){
    const task=pendingTask;pendingTask=null;
    $('rc-chosen')?.replaceChildren();
    if(current()!=='panel')return;
    filter(false);show('album');
    if(task)taskForm(task.id,task.title,'foto-'+id);
    else photoFor('foto-'+id)?.scrollIntoView({block:'center'});
  }
  function taskForm(id,title,initial){
    const form=node('form');
    const existing=data.tasks.find(x=>x.id===id);
    const photo=photoPicker(form,initial||existing?.photo,true);
    const note=field(form,'Lo que pasó','textarea',existing?.note||title,800);
    const date=field(form,'Fecha','date',existing?.date||Tiempo.day());
    form.append(button('Subir una foto nueva',()=>upload({id,title})));
    submit(form,'Guardar recuerdo',async()=>{
      await col('tasks').doc(id).set({title,photo:photo.value,date:date.value,note:clean(note)});
    });
    open('Recuerdo de la lista',form);
  }
  function decorateTask(wrap,item){
    const saved=data.tasks.find(x=>x.id===item.id);
    const parent=wrap.querySelector('.lista-item-body');
    parent.querySelector('.rc-task')?.remove();
    parent.append(button(saved?'Ver recuerdo':'Guardar recuerdo',()=>{
      if(!saved)return taskForm(item.id,item.text);
      const img=node('img','rc-photo');
      const photo=photoFor(saved.photo);
      if(photo){img.src=imageOf(photo);img.alt=titleOf(photo);}else img.hidden=true;
      open(saved.title,img,node('small','rc-note',shortDate(saved.date)),node('p','rc-text',saved.note),
        button('Editar recuerdo',()=>taskForm(item.id,item.text)));
    },'rc-task'));
  }
  function updateTasks(){
    document.querySelectorAll('.lista-item-done').forEach(el=>decorateTask(el,{id:el.dataset.id,text:el.querySelector('.lista-item-text').textContent}));
  }
  function offer(id,title){
    if(!modal.open)open('¡Panorama cumplido!',node('p','rc-text',title),
      button('Guardar recuerdo',()=>taskForm(id,title),'rc-primary'),button('Ahora no',()=>modal.close()));
  }
  let selectedPhoto='',choosing=false;
  function initMap(){
    if(map){map.invalidateSize();renderPlaces();return;}
    if(!window.L){$('rc-map-tip').textContent='No se pudo cargar el mapa. Vuelve a entrar.';return;}
    map=L.map('rc-map').setView([-39.8142,-73.2458],14);
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    tiles.on('tileerror',()=>{$('rc-map-tip').textContent='No se pudo cargar el mapa. Revisa tu conexión.';});
    markers=L.layerGroup().addTo(map);
    map.on('click',e=>{
      const {lat,lng}=e.latlng.wrap();
      placeForm({lat,lng,photo:selectedPhoto});selectedPhoto='';choosing=false;
      $('rc-place-add').textContent='Agregar lugar';
      $('rc-map-tip').textContent='Toca un pin para ver el recuerdo.';
    });
    renderPlaces();
  }
  function startPin(){
    choosing=!choosing;
    if(!choosing)selectedPhoto='';
    $('rc-map-tip').textContent=choosing?'Toca el punto exacto del mapa para guardar el lugar.':'Toca un pin para ver el recuerdo.';
    $('rc-place-add').textContent=choosing?'Cancelar selección':'Agregar lugar';
    $('rc-map').focus({preventScroll:true});
  }
  $('rc-place-add').onclick=startPin;
  function placeForm(place){
    const form=node('form');
    const title=field(form,'Lugar','text',place.title||'');
    title.placeholder='Ej. Costanera de Valdivia';
    const date=field(form,'Fecha','date',place.date||Tiempo.day());
    const note=field(form,'Lo que pasó aquí','textarea',place.note||'',1500);
    const photo=photoPicker(form,place.photo);
    const ref=place.id?col('places').doc(place.id):col('places').doc();
    submit(form,'Guardar lugar',async()=>{
      await ref.set({title:clean(title),lat:place.lat,lng:place.lng,note:clean(note),photo:photo.value,date:date.value});
    });
    if(place.id)removeButton(form,ref);
    open(place.id?'Editar recuerdo':'Nuevo recuerdo',form);
  }
  function renderPlaces(){
    const list=$('rc-places');list.replaceChildren();markers?.clearLayers();
    for(const place of data.places.slice().sort((a,b)=>b.date.localeCompare(a.date))){
      const {lat,lng,title,date,note,photo}=place;
      const view=()=>{
        map?.panTo([lat,lng]);
        const img=node('img','rc-photo');img.alt=title;
        const src=imageOf(photoFor(photo));
        if(src)img.src=src;else img.hidden=true;
        open(title,img,node('small','rc-note',shortDate(date)),node('p','rc-text',note),
          button('Editar recuerdo',()=>placeForm(place),'rc-simple','edit'));
      };
      if(markers)L.marker([lat,lng],{title,icon:L.divIcon({className:'rc-pin',iconSize:[33,33],iconAnchor:[16,33],
        html:'<div class="rc-marker"><span>♥</span></div>'})}).addTo(markers).on('click',view);
      list.append(entry(title,shortDate(date),view,photo));
    }
  }
  function download(items){
    const file=new Blob([Tiempo.calendar(items)],{type:'text/calendar;charset=utf-8'});
    const a=node('a');a.href=URL.createObjectURL(file);a.download='Nuestro-rincon.ics';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function dateForm(item={}){
    const form=node('form');
    const title=field(form,'Título','text',item.title||'');
    const date=field(form,'Fecha','date',item.date||Tiempo.day());
    const annual=field(form,'Repetir cada año','checkbox',item.annual);
    const ref=item.id?col('dates').doc(item.id):col('dates').doc();
    submit(form,'Guardar fecha',async()=>{await ref.set({title:clean(title),date:date.value,annual:annual.checked});});
    if(item.id){
      form.append(button('Descargar evento',()=>download([item])));
      removeButton(form,ref);
    }
    open(item.id?'Editar fecha':'Nueva fecha',form);
  }
  function renderDates(){
    const root=$('rc-dates');root.replaceChildren();
    const today=Tiempo.day(),items=Tiempo.upcoming(data.dates);
    for(const item of items.filter(it=>it.next>=today)){
      const line=entry(item.title,shortDate(item.next)+(item.annual?' · Cada año':''),()=>{
        if(item.id==='aniversario')download([item]);else dateForm(item);
      });
      const d=new Date(item.next+'T12:00:00Z');
      line.prepend(node('b','',d.getUTCDate()+' '+d.toLocaleDateString('es-CL',{month:'short',timeZone:'UTC'}).toUpperCase()));
      root.append(line);
    }
    const past=items.filter(it=>it.next<today);
    if(past.length){
      const details=node('details');
      details.append(node('summary','','Fechas pasadas'));
      for(const item of past.reverse())details.append(entry(item.title,shortDate(item.date),()=>dateForm(item)));
      root.append(details);
    }
  }
  $('rc-date-add').onclick=()=>dateForm();
  $('rc-export').onclick=()=>download(Tiempo.upcoming(data.dates).filter(it=>it.next>=Tiempo.day()));
  // La suscripción requiere que Calendario pueda consultar el servidor fuera de la página.
  const subscription=$('rc-subscribe');
  async function calendarLink(revoke=false){
    const token=await window.auth.currentUser.getIdToken();
    const response=await fetch(window.RINCON_CALENDAR_URL,{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({revoke})
    });
    if(!response.ok)throw Error('No se pudo conectar con el calendario.');
    if(revoke){modal.close();notify('La suscripción quedó desvinculada.');return;}
    const {url}=await response.json();
    const link=new URL(url);
    if(link.protocol!=='https:'||link.origin!==new URL(window.RINCON_CALENDAR_URL).origin)throw Error('Enlace de calendario incorrecto.');
    const a=node('a','rc-primary','Abrir Calendario del iPhone');a.href=url.replace(/^https:/,'webcal:');
    const copy=button('Copiar enlace privado',async()=>{
      try{await navigator.clipboard.writeText(url);notify('Enlace copiado.');}catch{notify('Usa el botón para abrir Calendario.');}
    });
    open('Suscripción privada',node('p','rc-text','Acepta la suscripción una sola vez en el iPhone. Edita las fechas en esta página. Quien tenga el enlace podrá ver los títulos y las fechas.'),
      a,copy,button('Desvincular mi calendario',async()=>{if(confirm('¿Desvincular el enlace de tu cuenta?'))try{await calendarLink(true);}catch(e){feedback(e);}}));
  }
  if(window.RINCON_CALENDAR_URL){
    subscription.hidden=false;
    subscription.onclick=async()=>{try{await calendarLink();}catch(e){feedback(e);}};
  }
  $('rc-letter-add').onclick=()=>{
    const form=node('form'),title=field(form,'Título','text');
    const date=field(form,'Abrir el día','date');date.min=Tiempo.day();
    const hour=field(form,'Hora de Valdivia','time','19:00');
    const text=field(form,'Mensaje','textarea','',5000);
    form.append(node('p','rc-note','Al sellarla, el mensaje se podrá leer desde la fecha elegida.'));
    submit(form,'Sellar cápsula',async()=>{
      const when=Tiempo.instant(date.value,hour.value);
      if(when.getTime()<=Date.now())throw Error('Elige una fecha y hora futuras.');
      const ref=col('capsules').doc(), batch=window.db.batch();
      const unlock=firebase.firestore.Timestamp.fromDate(when);
      batch.set(ref,{title:clean(title),by:author(),unlock});
      batch.set(ref.collection('private').doc('message'),{text:clean(text)});
      await batch.commit();
      window.Avisos?.event('capsulas',ref.id);
    });
    open('Nueva cápsula',form);
  };
  function renderLetters(){
    const root=$('rc-letters');root.replaceChildren();
    if(!data.capsules.length)root.append(node('p','rc-note','Aún no hay cápsulas. Escribe la primera.'));
    for(const item of data.capsules.slice().sort((a,b)=>a.unlock.toMillis()-b.unlock.toMillis())){
      const locked=item.unlock.toMillis()>Date.now();
      const label=item.unlock.toDate().toLocaleString('es-CL',{dateStyle:'long',timeStyle:'short',timeZone:Tiempo.zone});
      const line=entry(item.title,(locked?'Se abre el ':'Abrir · ')+label,async()=>{
        if(item.unlock.toMillis()>Date.now())return notify('Tu mensaje sigue sellado.');
        try{
          // Una lectura nueva permite evaluar la hora de apertura fuera del flujo de escucha.
          const ref=col('capsules').doc(item.id).collection('private').doc('message');
          const doc=await window.db.runTransaction(tx=>tx.get(ref));
          if(!doc.exists)throw Error('No se encontró la carta.');
          open(item.title,node('small','rc-note','De '+item.by+' · '+label),node('p','rc-text',doc.data().text));
        }catch(e){feedback(e);}
      });
      line.prepend(Rincon.icon(locked?'time':'mail'));line.disabled=locked;
      root.append(line);
    }
  }
  setInterval(()=>{
    if(document.hidden)return;
    if(current()==='capsula')renderLetters();
    if(current()==='fechas')renderDates();
  },30000);
  document.addEventListener('rincon:tab',e=>{
    cover();
    if(e.detail!=='mapa'){choosing=false;selectedPhoto='';$('rc-place-add').textContent='Agregar lugar';}
    if(e.detail==='mapa')requestAnimationFrame(initMap);
    if(e.detail==='fechas')renderDates();
    if(e.detail==='capsula')renderLetters();
  });
  refresh();renderDates();
  if(window._currentUser)connect(window._currentUser);
  return {connect,refresh,openPhoto,uploaded,offer,decorateTask,setCover,setLetters};
})();
