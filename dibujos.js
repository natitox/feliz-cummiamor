'use strict';
(()=>{
  const {$,node,button,open,modal}=Rincon;
  const call=(action,data)=>Avisos.request(action,data,20000);
  const board=$('sk-canvas'),ctx=board.getContext('2d',{willReadFrequently:true}),size=board.width,paper='#fffaf5';
  const info=$('sk-info'),send=$('sk-send'),more=$('sk-more'),wall=$('sk-drawings');
  const palette=[
    ['Negro','#000000'],['Frambuesa','#ce365c'],['Rosa','#fa90b2'],['Mandarina','#e8763f'],
    ['Miel','#f2bd3e'],['Menta','#45a786'],['Azul','#448ad1'],['Lila','#986ed1'],
    ['Rojo','#ef233c'],['Coral','#ff7276'],['Durazno','#ffb88c'],['Amarillo','#ffe357'],
    ['Lima','#b6de4e'],['Turquesa','#24c6cf'],['Cielo','#79baff'],['Lavanda','#c6a2fc'],
    ['Burdeos','#841c3b'],['Fucsia','#e81f92'],['Terracota','#aa4f33'],['Mostaza','#be8118'],
    ['Bosque','#247452'],['Petróleo','#106775'],['Marino','#203a81'],['Violeta','#6635af'],
    ['Pastel','#fed6de'],['Malva','#f1c4f1'],['Apricot','#ffe2c1'],['Vainilla','#fff1ad'],
    ['Pistacho','#bfeabe'],['Aguamarina','#96f2dc'],['Celeste','#bde6ff'],['Glicina','#e2d7ff'],
    ['Tinta','#402437'],['Chocolate','#714437'],['Canela','#ae7654'],['Arena','#e1bd98'],
    ['Grafito','#37383e'],['Gris','#868690'],['Plata','#c7c8cf'],['Blanco','#ffffff']
  ];
  let ink='#ce365c',erase=false,stroke=null,base=null,undo=[],dirty=false,sending=false,requestId='';
  let loadId=0,oldest=0,linked=false,setupScript='',account='';
  const me=()=>window._currentUsername;
  const here=()=>Rincon.current()==='dibujos';
  const title=row=>row.author===me()?'De mí':row.author==='snupi'?'De Snupi':'De Natito';
  function tell(text){info.textContent=text;}
  function controls(){
    $('sk-hint').hidden=dirty||!!base||!!stroke||!!editing;
    $('sk-hint').textContent=tool==='fill'&&!erase?'Toca para pintar el fondo':'Dibuja algo para mí ♡';
    $('sk-undo').disabled=sending||!undo.length;
    $('sk-clear').disabled=sending||(!dirty&&!base);
    $('sk-stickers').disabled=sending||!!stroke;
    send.disabled=sending||!dirty||!!stroke||!!editing;
    send.lastChild.textContent=sending?'Enviando…':'Enviar dibujito';
    $('sk-pens').hidden=!!editing;$('sk-adjust').hidden=!editing;
    $('sk-erase').setAttribute('aria-pressed',String(erase));
    for(const b of shapes)b.setAttribute('aria-pressed',String(!erase&&b.dataset.shape===tool));
    $('sk-sample').style.setProperty('--ink',erase?'#c9b5ba':ink);
    $('sk-sample').style.setProperty('--dot',Math.max(4,Number($('sk-width').value)/2)+'px');
    $('sk-colors').querySelectorAll('[data-color]').forEach(el=>el.setAttribute('aria-pressed',String(!erase&&el.dataset.color===ink)));
  }
  function swatch(name,color,action){
    const el=button('',action,'sk-swatch');
    el.dataset.color=color;el.title=name;el.setAttribute('aria-label',name);
    el.setAttribute('aria-pressed',String(!erase&&ink===color));
    el.style.setProperty('--swatch',color);
    return el;
  }
  function pick(name,color){
    erase=false;ink=color;
    if(!palette.slice(0,8).some(([,hex])=>hex===color)){
      const extra=swatch(name,color,()=>pick(name,color));
      $('sk-colors').children[7].replaceWith(extra);
    }else if(color===palette[7][1]){
      $('sk-colors').children[7].replaceWith(swatch(name,color,()=>pick(name,color)));
    }
    controls();
  }
  for(const [name,color] of palette.slice(0,8))$('sk-colors').append(swatch(name,color,()=>pick(name,color)));
  const moreColors=button('+',()=>{
    const colors=node('div','sk-palette');
    for(const [name,color] of palette)colors.append(swatch(name,color,()=>{pick(name,color);modal.close();}));
    const own=node('label','sk-custom','Elegir otro color');
    const input=node('input');input.type='color';input.value=ink;
    const value=node('span','',ink.toUpperCase());
    input.oninput=()=>{value.textContent=input.value.toUpperCase();};
    own.append(value,input);
    open('Más colores',colors,own,button('Usar este color',()=>{pick('Color '+input.value,input.value);modal.close();},'rc-primary'));
  },'sk-rainbow');
  moreColors.setAttribute('aria-label','Más colores');moreColors.title='Más colores';
  $('sk-colors').append(moreColors);
  $('sk-width').oninput=controls;
  $('sk-erase').onclick=()=>{erase=!erase;controls();};
  let layers=[],editing=null,drag=null,tool='pen',backdrop=paper;
  const shapes=document.querySelectorAll('#sk-pens [data-shape]');
  for(const b of shapes)b.onclick=()=>{
    if(stroke||sending)return;
    tool=b.dataset.shape;erase=false;controls();
    tell({pen:'',circle:'Arrastra desde el centro hacia el borde.',square:'Arrastra desde una esquina hacia la opuesta.',line:'Arrastra de un extremo al otro.',rect:'Arrastra de una esquina a la otra.',fill:'Elige un color y toca el lienzo para pintar el fondo.'}[tool]);
  };
  const background=node('canvas');background.width=background.height=size;
  const radians=angle=>angle*Math.PI/180;
  function blank(image=null){
    base=image;backdrop=paper;layers=[];editing=drag=stroke=null;dirty=false;undo=[];erase=false;requestId='';tool='pen';
    if(image){
      // Las respuestas parten de un PNG plano. Separa el color del papel original.
      base=node('canvas');base.width=base.height=size;
      const p=base.getContext('2d');p.drawImage(image,0,0,size,size);
      const pixels=p.getImageData(0,0,size,size),d=pixels.data;
      for(let i=0;i<d.length;i+=4)if(d[i]===255&&d[i+1]===250&&d[i+2]===245)d[i+3]=0;
      p.putImageData(pixels,0,0);
    }
    paint();controls();
  }
  function remember(){
    if(undo.length>=12)undo.shift();
    undo.push({layers:layers.slice(),backdrop});requestId='';
  }
  function drawPen(line,start=0){
    ctx.fillStyle=ctx.strokeStyle=line.eraser?backdrop:line.color;
    ctx.lineWidth=line.width;ctx.lineJoin=ctx.lineCap='round';
    const points=line.points;
    if(line.tool!=='pen'){
      const [[x,y],[a,b]]=points,dx=a-x,dy=b-y;
      ctx.beginPath();
      if(line.tool==='line'){
        ctx.moveTo(x,y);ctx.lineTo(a,b);
      }else if(line.tool==='circle'){
        ctx.arc(x,y,Math.hypot(dx,dy),0,Math.PI*2);
      }else if(line.tool==='rect'){
        ctx.lineJoin='miter';ctx.rect(x,y,dx,dy);
      }else{
        const length=Math.max(Math.abs(dx),Math.abs(dy));
        ctx.lineJoin='miter';ctx.rect(x,y,dx<0?-length:length,dy<0?-length:length);
      }
      ctx.stroke();return;
    }
    if(!start){
      ctx.beginPath();ctx.arc(...points[0],line.width/2,0,Math.PI*2);ctx.fill();
    }
    ctx.beginPath();ctx.moveTo(...points[start]);
    for(let n=start+1;n<points.length;n++)ctx.lineTo(...points[n]);
    ctx.stroke();
  }
  function drawSticker(item,outline=false){
    const {img,x,y,side,angle}=item;
    ctx.save();ctx.translate(x,y);ctx.rotate(radians(angle));
    ctx.drawImage(img,-side/2,-side/2,side,side);
    if(outline){
      ctx.lineWidth=2;ctx.setLineDash([9,8]);ctx.strokeStyle='#c43560';
      ctx.strokeRect(-side/2-5,-side/2-5,side+10,side+10);
    }
    ctx.restore();
  }
  function paint(){
    ctx.fillStyle=backdrop;ctx.fillRect(0,0,size,size);
    if(base)ctx.drawImage(base,0,0,size,size);
    layers.forEach((layer,i)=>{
      if(editing?.index===i)drawSticker(editing,true);
      else if(layer.img)drawSticker(layer);
      else drawPen(layer);
    });
    if(editing?.index===layers.length)drawSticker(editing,true);
  }
  function edit(item,index){
    editing={...item,index};drag=null;
    $('sk-scale').value=item.side;$('sk-turn').value=item.angle;
    $('sk-remove').hidden=index===layers.length;
    tell('');paint();controls();
  }
  function done(mode){
    if(!editing)return;
    if(mode!=='cancel'){
      remember();
      const {index,...sticker}=editing;
      if(mode==='delete')layers.splice(index,1);else layers[index]=sticker;
      dirty=layers.length>0||backdrop!==paper;erase=false;
    }
    editing=drag=null;paint();controls();
  }
  $('sk-stickers').onclick=()=>{
    const owner=account;
    Stickers.choose(owner,img=>{
      if(account===owner&&here()&&!sending)edit({img,x:size/2,y:size/2,side:230,angle:0},layers.length);
    });
  };
  $('sk-place').onclick=()=>done('save');
  $('sk-remove').onclick=()=>done('delete');
  $('sk-cancel').onclick=()=>done('cancel');
  $('sk-scale').oninput=()=>{editing.side=Number($('sk-scale').value);paint();};
  $('sk-turn').oninput=()=>{editing.angle=Number($('sk-turn').value);paint();};
  function point(e){
    const r=board.getBoundingClientRect();
    return [(e.clientX-r.left)*size/r.width,(e.clientY-r.top)*size/r.height];
  }
  function hit(x,y){
    for(let n=layers.length-1;n>=0;n--){
      const item=layers[n];if(!item.img)continue;
      const a=radians(item.angle),dx=x-item.x,dy=y-item.y;
      if(Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<item.side/2 &&
        Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<item.side/2)return n;
    }
    return -1;
  }
  board.onpointerdown=e=>{
    if(sending||stroke||drag||e.button!==0||(!editing&&!base&&!dirty&&erase))return;
    e.preventDefault();board.setPointerCapture(e.pointerId);tell('');
    const [x,y]=point(e);
    if(editing){drag={id:e.pointerId,dx:x-editing.x,dy:y-editing.y};return;}
    if(!erase&&tool==='fill'){
      if(backdrop!==ink){remember();backdrop=ink;dirty=layers.length>0||backdrop!==paper;paint();}
      tool='pen';controls();return;
    }
    stroke={id:e.pointerId,points:[[x,y]],color:erase?paper:ink,width:Number($('sk-width').value)*(erase?2:1),hit:erase?-1:hit(x,y)};
    stroke.eraser=erase;stroke.tool=erase?'pen':tool;
    if(stroke.tool==='pen')drawPen(stroke);
    else{
      stroke.points.push([x,y]);
      background.getContext('2d').drawImage(board,0,0);
    }
    controls();
  };
  function trace(e){
    if(stroke?.id!==e.pointerId)return;
    const [x,y]=point(e),[x0,y0]=stroke.points[0];
    if(Math.hypot(x-x0,y-y0)>6)stroke.hit=-1;
    if(stroke.tool!=='pen'){
      stroke.points[1]=[x,y];ctx.drawImage(background,0,0);drawPen(stroke);return;
    }
    stroke.points.push([x,y]);drawPen(stroke,stroke.points.length-2);
  }
  board.onpointermove=e=>{
    if(drag?.id===e.pointerId){
      const [x,y]=point(e);
      editing.x=Math.min(size,Math.max(0,x-drag.dx));editing.y=Math.min(size,Math.max(0,y-drag.dy));
      paint();return;
    }
    if(stroke?.id!==e.pointerId)return;
    const points=e.getCoalescedEvents?.();
    if(points?.length)points.forEach(trace);else trace(e);
  };
  function finish(e){
    if(drag?.id===e.pointerId){drag=null;return;}
    if(stroke?.id!==e.pointerId)return;
    if(e.type==='pointerup')trace(e);
    const line=stroke;stroke=null;
    if(line.tool!=='pen'&&(e.type!=='pointerup'||Math.hypot(line.points[0][0]-line.points[1][0],line.points[0][1]-line.points[1][1])<2)){
      paint();controls();return;
    }
    if(line.hit>=0){edit(layers[line.hit],line.hit);return;}
    remember();layers.push(line);dirty=true;controls();
  }
  board.onpointerup=board.onpointercancel=board.onlostpointercapture=finish;
  $('sk-undo').onclick=()=>{
    if(!undo.length||sending||stroke||editing)return;
    ({layers,backdrop}=undo.pop());dirty=!!layers.length||backdrop!==paper;requestId='';paint();tell('');controls();
  };
  $('sk-clear').onclick=()=>{
    if(sending||stroke||editing)return;
    open('¿Limpiar el lienzo?',node('p','rc-note','Solo se borrará lo que estás dibujando ahora.'),
      button('Limpiar',()=>{blank();modal.close();tell('');},'rc-primary'),button('Seguir dibujando',()=>modal.close()));
  };
  function encode(){
    const output=node('canvas'),painter=output.getContext('2d');
    for(const width of [640,480,320,240,192,160,128]){
      output.width=output.height=width;
      painter.drawImage(board,0,0,width,width);
      // El widget acepta PNG cuadrados desde 320 px. Limita el peso de fotos complejas.
      if(width<320){
        const small=node('canvas');small.width=small.height=width;
        small.getContext('2d').drawImage(output,0,0);
        output.width=output.height=320;painter.imageSmoothingEnabled=false;
        painter.drawImage(small,0,0,320,320);
      }
      const encoded=output.toDataURL('image/png').split(',')[1];
      if(encoded&&encoded.length<=180000)return encoded;
    }
    return null;
  }
  send.onclick=async()=>{
    if(!dirty||stroke||sending||editing)return;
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
    const reply=button(dirty||editing?'Reemplazar borrador y responder':'Dibujar encima',async()=>{
      if(sending)return;
      try{await img.decode();}catch{return;}
      if(!modal.open||!img.isConnected)return;
      blank(img);modal.close();showEditor();window.scrollTo(0,0);
      tell('Agrega tu parte. El original queda guardado.');
    },'rc-primary','brush');
    open(title(row),img,node('p','rc-note',dirty||editing?'Tienes un dibujo sin enviar. Al responder lo reemplazarás.':'Puedes responder sobre una copia.'),reply);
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
