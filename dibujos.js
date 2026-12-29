'use strict';
(()=>{
  const {$,node,button,open,modal}=Rincon;
  const call=(action,data)=>Avisos.request(action,data,20000);
  const board=$('sk-canvas'),ctx=board.getContext('2d',{willReadFrequently:true}),size=board.width,paper='#fffaf5';
  const info=$('sk-info'),send=$('sk-send'),more=$('sk-more'),wall=$('sk-drawings');
  const palette=[['Frambuesa','#ce365c'],['Rosa','#fa90b2'],['Mandarina','#e8763f'],['Miel','#f2bd3e'],['Menta','#45a786'],['Azul','#448ad1'],['Lila','#986ed1'],['Tinta','#402437']];
  let ink=palette[0][1],erase=false,stroke=null,base=null,undo=[],dirty=false,sending=false,requestId='';
  let loadId=0,oldest=0,linked=false,setupScript='',account='';
  const me=()=>window._currentUsername;
  const here=()=>Rincon.current()==='dibujos';
  const title=row=>row.author===me()?'De mí':row.author==='snupi'?'De Snupi':'De Natito';
  function tell(text){info.textContent=text;}
  function controls(){
    $('sk-hint').hidden=dirty||!!base||!!stroke;
    $('sk-undo').disabled=sending||!undo.length;
    $('sk-clear').disabled=sending||(!dirty&&!base);
    send.disabled=sending||!dirty||!!stroke;
    send.lastChild.textContent=sending?'Enviando…':'Enviar dibujito';
    $('sk-erase').setAttribute('aria-pressed',String(erase));
    $('sk-sample').style.setProperty('--ink',erase?'#c9b5ba':ink);
    $('sk-sample').style.setProperty('--dot',Math.max(4,Number($('sk-width').value)/2)+'px');
    Array.from($('sk-colors').children).forEach((el,i)=>el.setAttribute('aria-pressed',String(!erase&&palette[i][1]===ink)));
  }
  for(const [name,color] of palette){
    const swatch=button('',()=>{ink=color;erase=false;controls();},'');
    swatch.setAttribute('aria-label',name);swatch.style.setProperty('--swatch',color);
    $('sk-colors').append(swatch);
  }
  $('sk-width').oninput=controls;
  $('sk-erase').onclick=()=>{erase=!erase;controls();};
  function blank(image=null){
    base=image;stroke=null;dirty=false;undo=[];erase=false;requestId='';
    ctx.fillStyle=paper;ctx.fillRect(0,0,size,size);
    if(base)ctx.drawImage(base,0,0,size,size);
    controls();
  }
  function remember(){
    if(undo.length>=12)undo.shift();
    undo.push({pixels:ctx.getImageData(0,0,size,size),dirty});
  }
  function point(e){
    const r=board.getBoundingClientRect();
    return [(e.clientX-r.left)*size/r.width,(e.clientY-r.top)*size/r.height];
  }
  board.onpointerdown=e=>{
    if(sending||stroke||e.button!==0||(!base&&!dirty&&erase))return;
    e.preventDefault();board.setPointerCapture(e.pointerId);remember();tell('');
    const [x,y]=point(e);
    stroke={id:e.pointerId,x,y};requestId='';
    ctx.fillStyle=ctx.strokeStyle=erase?paper:ink;
    ctx.lineWidth=Number($('sk-width').value)*(erase?2:1);
    ctx.lineJoin=ctx.lineCap='round';
    ctx.beginPath();ctx.arc(x,y,ctx.lineWidth/2,0,Math.PI*2);ctx.fill();controls();
  };
  function trace(e){
    if(stroke?.id!==e.pointerId)return;
    const [x,y]=point(e);
    ctx.beginPath();ctx.moveTo(stroke.x,stroke.y);ctx.lineTo(x,y);ctx.stroke();
    stroke.x=x;stroke.y=y;
  }
  board.onpointermove=e=>{
    if(stroke?.id!==e.pointerId)return;
    const points=e.getCoalescedEvents?.();
    if(points?.length)points.forEach(trace);else trace(e);
  };
  function finish(e){
    if(stroke?.id!==e.pointerId)return;
    if(e.type==='pointerup')trace(e);
    stroke=null;dirty=true;controls();
  }
  board.onpointerup=board.onpointercancel=board.onlostpointercapture=finish;
  $('sk-undo').onclick=()=>{
    if(!undo.length||sending||stroke)return;
    const prev=undo.pop();ctx.putImageData(prev.pixels,0,0);
    dirty=prev.dirty;requestId='';tell('');controls();
  };
  $('sk-clear').onclick=()=>{
    if(sending||stroke)return;
    open('¿Limpiar el lienzo?',node('p','rc-note','Solo se borrará lo que estás dibujando ahora.'),
      button('Limpiar',()=>{blank();modal.close();tell('');},'rc-primary'),button('Seguir dibujando',()=>modal.close()));
  };
  function encode(){
    for(const width of [640,480,320]){
      const output=document.createElement('canvas');output.width=output.height=width;
      const painter=output.getContext('2d');
      painter.fillStyle=paper;painter.fillRect(0,0,width,width);
      painter.drawImage(board,0,0,width,width);
      const encoded=output.toDataURL('image/png').split(',')[1];
      if(encoded&&encoded.length<=180000)return encoded;
    }
    return null;
  }
  send.onclick=async()=>{
    if(!dirty||stroke||sending)return;
    const image=encode();
    if(!image){tell('El dibujo pesa demasiado. Prueba con menos detalles.');return;}
    const owner=account;
    requestId ||= crypto.randomUUID();
    sending=true;controls();tell('');
    try{
      await call('drawSend',{id:requestId,image});
      if(owner!==account)return;
      blank();
      if(here()){showAlbum();tell('¡Dibujito enviado!');}
    }catch(e){
      tell(e.status===429?'Espera unos segundos y vuelve a enviar.':'No se pudo enviar. Tu dibujo sigue aquí para reintentar.');
    }finally{sending=false;controls();}
  };
  function chooseTab(album){
    $('sk-paint').setAttribute('aria-pressed',String(!album));
    $('sk-view').setAttribute('aria-pressed',String(album));
    $('sk-editor').hidden=album;$('sk-album').hidden=!album;tell('');
  }
  function showEditor(){loadId++;chooseTab(false);}
  function picture(row){
    const img=node('img');img.alt='Dibujo '+title(row).toLowerCase();
    img.src='data:image/png;base64,'+row.image;return img;
  }
  function detail(row){
    const img=picture(row);img.className='sk-full';
    const reply=button(dirty?'Reemplazar borrador y responder':'Dibujar encima',async()=>{
      if(sending)return;
      try{await img.decode();}catch{return;}
      if(!modal.open||!img.isConnected)return;
      blank(img);modal.close();showEditor();window.scrollTo(0,0);
      tell('Agrega tu parte. El original queda guardado.');
    },'rc-primary','brush');
    open(title(row),img,node('p','rc-note',dirty?'Tienes un dibujo sin enviar. Al responder lo reemplazarás.':'Puedes responder sobre una copia.'),reply);
  }
  async function gallery(append=false){
    const version=++loadId;
    more.hidden=true;
    if(!append){oldest=0;wall.replaceChildren();}
    try{
      const {rows,more:hasMore,linked:active}=await call('drawList',append?{before:oldest}:{});
      if(version!==loadId||!here())return;
      linked=active;
      for(const row of rows){
        const item=button('',()=>detail(row),'sk-photo');
        const stamp=node('time','',new Date(row.created).toLocaleString('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}));
        item.append(picture(row),node('span','',title(row)),stamp);
        wall.append(item);oldest=row.n;
      }
      more.textContent='Ver anteriores';more.hidden=!hasMore;
      if(!wall.children.length)tell('Aquí se guardarán los dibujos de los dos.');
    }catch{
      if(version!==loadId)return;
      tell('No se pudieron cargar los dibujos.');more.textContent='Reintentar';more.hidden=false;
    }
  }
  function showAlbum(){chooseTab(true);gallery();}
  $('sk-view').onclick=showAlbum;$('sk-paint').onclick=showEditor;
  more.onclick=()=>{tell('');gallery(!!oldest);};
  function loadScript(){
    return fetch('Dibujitos.scriptable.js?v=14',{redirect:'error',credentials:'omit'}).then(async response=>{
      const text=await response.text();
      if(!response.ok||!text.startsWith('// Variables used by Scriptable.'))throw Error();
      setupScript=text;
    });
  }
  function widgetSettings(){
    const panel=node('div','sk-setup');
    const heading=node('p','','1. Instala '),link=node('a','','Scriptable');
    link.href='https://apps.apple.com/cl/app/scriptable/id1405459188';link.target='_blank';link.rel='noopener noreferrer';
    heading.append(link,' y toca + para crear un script llamado «Dibujitos».');
    const status=node('small');status.setAttribute('role','status');
    const manual=node('textarea');manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','Texto para copiar');
    async function copy(value,message){
      manual.hidden=true;manual.value='';
      try{await navigator.clipboard.writeText(value);status.textContent=message;}
      catch{manual.value=value;manual.hidden=false;manual.focus();manual.select();status.textContent='Mantén presionado el texto seleccionado y toca Copiar.';}
    }
    const script=button('Copiar script',()=>copy(setupScript,'Script copiado. Pégalo en Scriptable.'),'rc-primary');
    if(!setupScript){
      script.disabled=true;
      loadScript().then(()=>script.disabled=false).catch(()=>status.textContent='No se pudo cargar el script. Cierra y reabre esta ventana.');
    }
    let code='';
    const generate=button('Generar código personal',async()=>{
      generate.disabled=true;copyCode.hidden=true;manual.hidden=true;manual.value='';
      try{
        const result=await call('drawPair');
        if(!panel.isConnected||!modal.open)return;
        code=result.code;copyCode.hidden=false;generate.textContent='Generar otro código';
        status.textContent='Dura 10 minutos y sirve una sola vez. No lo compartas.';
      }catch{status.textContent='No pude generar el código. Revisa tu conexión.';}
      finally{generate.disabled=false;}
    });
    const copyCode=button('Copiar código',()=>copy(code,'Código copiado. Pégalo al ejecutar el script con ▶.'),'rc-primary');
    copyCode.hidden=true;
    const revoke=button('Desvincular mi widget',()=>{
      open('¿Desvincular el widget?',node('p','rc-note','El widget de tu cuenta dejará de recibir dibujos. iOS puede seguir mostrando la última imagen hasta que se actualice.'),
        button('Desvincular',async e=>{
          e.currentTarget.disabled=true;
          try{await call('drawRevoke');linked=false;modal.close();tell('Widget desvinculado.');}
          catch{$('rc-feedback').textContent='No se pudo desvincular. Vuelve a intentarlo.';}
        },'rc-primary'),button('Cancelar',()=>modal.close()));
    });
    panel.append(node('small','',linked?'Tu widget está vinculado. Para cambiar de iPhone, repite estos pasos.':'Cada uno hace estos pasos en su iPhone, con su propia cuenta.'),
      heading,script,node('p','','2. Pega el script y guárdalo. Vuelve aquí y genera tu código.'),
      generate,copyCode,manual,status,
      node('p','','3. En Scriptable, abre Dibujitos, toca ▶ y pega el código. Si pide permiso para conectarse a rincon-avisos.rincon-avisos.workers.dev, permítelo.'),
      node('p','','4. Mantén pulsada la pantalla de inicio → Editar → Agregar widget → Scriptable. Elige el cuadrado. En Editar widget selecciona «Dibujitos».'),
      node('small','','Muestra el último dibujo que te enviaron. iOS decide cuándo actualizarlo. Para recibir avisos, activa Dibujitos en Más → Notificaciones.'),
      revoke);
    modal.addEventListener('close',()=>{code='';manual.value='';},{once:true});
    open('Widget del iPhone',panel);
  }
  $('sk-widget').onclick=widgetSettings;
  document.addEventListener('rincon:tab',event=>{
    if(event.detail!=='dibujos'){loadId++;return;}
    const owner=window.auth?.currentUser?.uid;
    if(owner!==account){account=owner;linked=false;wall.replaceChildren();blank();}
    if(!setupScript)loadScript().catch(()=>{});
    showEditor();
  });
  document.addEventListener('rincon:dibujo-recibido',showAlbum);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&here()&&!$('sk-album').hidden&&!modal.open&&!window.scrollY)gallery();
  });
  blank();
})();
