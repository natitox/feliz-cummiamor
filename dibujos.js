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
    $('sk-hint').textContent=tool==='fill'&&!erase?'Toca para rellenar el fondo':'Dibuja algo para mí ♡';
    $('sk-undo').disabled=sending||!undo.length;
    $('sk-clear').disabled=sending||(!dirty&&!base);
    $('sk-stickers').disabled=sending||!!stroke;
    send.disabled=sending||!dirty||!!stroke||!!editing;
    send.lastChild.textContent=sending?'Enviando…':base?'Enviar versión':'Enviar dibujito';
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
    tell({pen:'',circle:'Arrastra desde el centro hacia el borde.',square:'Arrastra desde una esquina hacia la opuesta.',line:'Arrastra de un extremo al otro.',rect:'Arrastra de una esquina a la otra.',fill:'Toca dentro de una figura cerrada o en el fondo.'}[tool]);
  };
  const background=node('canvas');background.width=background.height=size;
  const radians=angle=>angle*Math.PI/180;
  function blank(image=null){
    base=image;backdrop=paper;layers=[];editing=drag=stroke=null;dirty=false;undo=[];erase=false;requestId='';tool='pen';
    paint();controls();
  }
  function remember(){
    if(undo.length>=12)undo.shift();
    undo.push({layers:layers.slice(),backdrop});requestId='';
  }
  // Visita cada píxel como máximo una vez. Los vecinos diagonales no cruzan el contorno.
  const queue=new Uint32Array(size*size),visited=new Uint8Array(size*size);
  function fillArea({x,y,color}){
    const frame=ctx.getImageData(0,0,size,size),d=frame.data;
    const seed=y*size+x,offset=seed*4;
    const r=d[offset],g=d[offset+1],b=d[offset+2],rgb=parseInt(color.slice(1),16);
    const red=rgb>>16,green=rgb>>8&255,blue=rgb&255;
    if(r===red&&g===green&&b===blue)return false;
    visited.fill(0);
    let end=0;
    // Conserva el suavizado de las curvas sin avanzar al otro lado del borde.
    function tintEdge(j,k){
      const dr=d[k]-r,dg=d[k+1]-g,db=d[k+2]-b;
      const delta=dr*dr+dg*dg+db*db;
      if(delta<100)return;
      const t=((d[j]-r)*dr+(d[j+1]-g)*dg+(d[j+2]-b)*db)/delta;
      if(t<=0||t>=1||Math.abs(d[j]-r-t*dr)>3||Math.abs(d[j+1]-g-t*dg)>3||Math.abs(d[j+2]-b-t*db)>3)return;
      d[j]=red+(d[k]-red)*t;d[j+1]=green+(d[k+1]-green)*t;d[j+2]=blue+(d[k+2]-blue)*t;
    }
    function visit(i,step){
      if(visited[i])return;
      visited[i]=1;
      const j=i*4;
      if(Math.abs(d[j]-r)>5||Math.abs(d[j+1]-g)>5||Math.abs(d[j+2]-b)>5){
        const next=i+step;
        if(next>=0&&next<queue.length&&!visited[next]&&(Math.abs(step)===size||Math.abs(next%size-i%size)===1))tintEdge(j,next*4);
        return;
      }
      queue[end++]=i;
    }
    visit(seed,0);
    for(let n=0;n<end;n++){
      const i=queue[n],col=i%size,j=i*4;
      if(col>0)visit(i-1,-1);
      if(col<size-1)visit(i+1,1);
      if(i>=size)visit(i-size,-size);
      if(i<queue.length-size)visit(i+size,size);
      d[j]=red;d[j+1]=green;d[j+2]=blue;
    }
    ctx.putImageData(frame,0,0);
    return true;
  }
  function fillAt(x,y){
    const clamp=n=>Math.max(0,Math.min(size-1,Math.floor(n)));
    if(!base&&!layers.length){
      if(backdrop===ink)return;
      remember();backdrop=ink;dirty=ink!==paper;
      paint();
    }else{
      const fill={tool:'fill',x:clamp(x),y:clamp(y),color:ink};
      if(!fillArea(fill))return;
      remember();layers.push(fill);dirty=true;
    }
    controls();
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
      if(editing?.index===i)return;
      else if(layer.img)drawSticker(layer);
      else if(layer.tool==='fill')fillArea(layer);
      else drawPen(layer);
    });
    if(editing){
      // Al arrastrar un sticker basta con repintar la vista previa.
      background.getContext('2d').drawImage(board,0,0);
      previewSticker();
    }
  }
  function previewSticker(){ctx.drawImage(background,0,0);drawSticker(editing,true);}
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
      dirty=layers.length>0||backdrop!==paper;erase=false;tool='pen';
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
  $('sk-scale').oninput=()=>{editing.side=Number($('sk-scale').value);previewSticker();};
  $('sk-turn').oninput=()=>{editing.angle=Number($('sk-turn').value);previewSticker();};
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
    if(!erase&&tool==='fill'){fillAt(x,y);return;}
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
      previewSticker();return;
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
    const mine=row.author===me();
    async function start(target){
      if(sending||!modal.open)return;
      try{await img.decode();}catch{$('rc-feedback').textContent='No se pudo abrir el dibujo.';return;}
      if(!modal.open||!target.isConnected||!here())return;
      blank(img);modal.close();showEditor();window.scrollTo(0,0);
      tell('Agrega tu parte y toca «Enviar versión». El original se conserva.');
    }
    const reply=button(mine?'Seguir en una copia':'Dibujar encima y responder',e=>{
      if(!dirty&&!editing){start(e.currentTarget);return;}
      open('¿Reemplazar tu borrador?',
        node('p','sk-caution','Tienes un dibujo sin enviar. Si abres esta copia, perderás los cambios del lienzo. El dibujo de la galería se conserva.'),
        button('Conservar mi borrador',()=>{modal.close();showEditor();},'rc-primary'),
        button('Reemplazar y abrir copia',e=>start(e.currentTarget)));
    },'rc-primary','brush');
    reply.disabled=sending;
    open(title(row),img,node('p','rc-note sk-detail-note','Puedes dibujar sobre una copia. Solo aparecerá otra versión en la galería cuando la envíes.'),reply);
    if(mine){
      const remove=button('Eliminar dibujo',()=>confirmDelete(row),'rc-simple sk-delete');
      remove.prepend($('sk-clear').querySelector('svg').cloneNode(true));
      $('rc-body').append(remove);
    }
  }
  const source=$('sk-source');
  let pinned=null,pinning=false;
  const isPinned=row=>!!pinned&&row.n===pinned.n&&row.created===pinned.created;
  const stampFor=row=>new Date(row.created).toLocaleString('es-CL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  function updateChoice(){
    source.hidden=false;
    const text=node('div','');
    text.append(node('strong','',pinned?'Elegiste este dibujo para su widget':'Su widget se actualiza solo'),
      node('small','',pinned?stampFor(pinned)+' · Hasta tu próximo envío.':'Puedes elegir uno de los tuyos hasta que le envíes otro.'));
    source.replaceChildren(text);
    if(pinned){
      const reset=button('Usar el último',()=>chooseWidget(null),'rc-simple');
      reset.disabled=pinning;source.append(reset);
    }
    for(const el of wall.querySelectorAll('.sk-pin')){
      const active=isPinned({n:Number(el.dataset.n),created:Number(el.dataset.created)});
      el.setAttribute('aria-pressed',String(active));
      el.setAttribute('aria-label',active?'Volver al último dibujo que le envié':'Poner este dibujo en su widget');
      el.lastChild.textContent=active?'En su widget':'Poner en su widget';
      el.disabled=pinning;
    }
  }
  async function chooseWidget(row){
    if(pinning||(row&&row.author!==me()))return;
    const owner=account;
    pinning=true;updateChoice();tell('');
    try{
      const data=await call('drawPlace',row?{n:row.n,ref:row.ref}:{n:0});
      if(account!==owner)return;
      pinned=data.placed;
      const message=pinned?'Elegido para su widget hasta que le envíes otro.':'Volverá al último que le enviaste.';
      Rincon.notify(message+' Se verá cuando iOS actualice el widget.');
    }catch(error){
      if(account!==owner)return;
      if(error.status===404){gallery();Rincon.notify('Ese dibujo ya no está disponible.');}
      else Rincon.notify('No se pudo cambiar el widget. Vuelve a intentarlo.');
    }finally{pinning=false;if(account===owner)updateChoice();}
  }
  function card(row){
    const cell=node('article','sk-card');
    const item=button('',()=>detail(row),'sk-photo');
    item.append(picture(row),node('span','',title(row)),node('time','',stampFor(row)));
    cell.append(item);
    if(row.author===me()){
      const controls=node('div','sk-commands');
      const pin=button('',()=>chooseWidget(isPinned(row)?null:row),'sk-pin');
      pin.dataset.n=String(row.n);pin.dataset.created=String(row.created);
      pin.append(Rincon.icon('heart'),node('span','','Poner en su widget'));
      const bin=button('',()=>confirmDelete(row),'sk-bin');
      bin.title='Eliminar dibujo';
      bin.setAttribute('aria-label','Eliminar mi dibujo del '+stampFor(row));
      bin.append($('sk-clear').querySelector('svg').cloneNode(true));
      controls.append(pin,bin);cell.append(controls);
    }
    return cell;
  }
  function confirmDelete(row){
    if(row.author!==me())return;
    const thumb=picture(row);thumb.className='sk-check-image';
    open('¿Eliminar tu dibujo?',thumb,node('p','sk-caution','Se quitará de la galería de ambos. Las respuestas ya enviadas se conservarán.'),
      button('Continuar',()=>finalDelete(row),'rc-primary'),button('Cancelar',()=>modal.close()));
  }
  function finalDelete(row){
    if(row.author!==me())return;
    const cancel=button('Cancelar',()=>modal.close());
    const remove=button('Sí, eliminar para los dos',async()=>{
      remove.disabled=cancel.disabled=true;
      try{
        await call('drawDelete',{n:row.n,ref:row.ref});
      }catch(error){
        if(error.status!==404){
          remove.disabled=cancel.disabled=false;
          if(remove.isConnected)$('rc-feedback').textContent='No se pudo eliminar. Revisa tu conexión y vuelve a intentarlo.';
          return;
        }
      }
      if(modal.open&&remove.isConnected)modal.close();
      if(here()&&!$('sk-album').hidden){gallery();Rincon.notify('Dibujo eliminado.');}
    },'rc-primary sk-confirm-delete');
    open('¿Confirmas que quieres borrarlo?',node('p','sk-caution','El dibujo del '+stampFor(row)+' se borrará definitivamente. Esta acción no se puede deshacer.'),
      node('p','rc-note','Si aparece en el widget, desaparecerá cuando se actualice.'),cancel,remove);
  }
  async function gallery(append=false){
    const version=++loadId;
    more.hidden=true;
    if(!append){oldest=0;source.hidden=true;wall.replaceChildren();}
    try{
      const {rows,more:hasMore,linked:active,placed:choice}=await call('drawList',append?{before:oldest}:{});
      if(version!==loadId||!here())return;
      linked=active;
      if(!append&&!pinning)pinned=choice||null;
      for(const row of rows){wall.append(card(row));oldest=row.n;}
      updateChoice();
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
    return fetch('Dibujitos.scriptable.js?v=20',{redirect:'error',credentials:'omit',cache:'no-store'}).then(async response=>{
      const text=await response.text();
      if(!response.ok||!text.startsWith('// Variables used by Scriptable.')||!text.includes('// Dibujitos · v20 ·'))throw Error();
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
    const script=button('Copiar script actualizado',()=>copy(setupScript,'Copiado. Pégalo en Dibujitos y guarda los cambios.'),'rc-primary');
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
    const guide=node('details');
    const run=node('a','','Vincular desde Scriptable');
    run.href='scriptable:///run/Dibujitos?vincular=1';
    guide.append(node('summary','','Vincular o cambiar de iPhone'),heading,
      node('p','','2. Pega el script, guárdalo y genera tu código personal.'),
      generate,copyCode,
      node('p','','3. Abre Dibujitos en Scriptable, pulsa ▶ y pega el código. Si ya habías vinculado otra cuenta, usa este enlace.'),
      run,
      node('p','','4. En la pantalla de inicio añade el widget de Scriptable, edítalo y selecciona el script Dibujitos. El formato cuadrado aprovecha mejor el dibujo.'),
      revoke);
    const settings=node('details');
    settings.append(node('summary','','Abrir «Nuestros dibujos» al tocar el widget'),
      node('p','','1. Abre Cartas Nupi desde su icono de Inicio y comprueba que llegas al menú con tu cuenta.'),
      node('p','','2. En Atajos (Shortcuts), crea un atajo llamado exactamente Nuestros dibujos.'),
      node('p','','3. Añade Ejecutar script (Run Script) de Scriptable. Elige Dibujitos y escribe dibujos en Parámetro. Si aparece Abrir al ejecutar, desactívalo.'),
      node('p','','4. Añade Abrir URLs (Open URLs) y usa el resultado de la acción anterior. Ejecuta el atajo para probarlo.'),
      node('p','','Si abre otra app o no abre nada, mantén pulsado el icono de Cartas Nupi y elige Compartir → Copiar. En el atajo cambia dibujos por ese enlace completo. No agregues nada al final.'),
      node('p','','El toque requiere conexión. La apertura del icono depende de iOS y puede mostrarse brevemente Scriptable o Atajos.'));
    const fit=node('details');
    fit.append(node('summary','','Ajustar la imagen'),
      node('p','','El dibujo se muestra completo y centrado. En un widget rectangular quedan márgenes a los lados. Si prefieres recortarlo, escribe cubrir en Editar widget → Parámetro.'));
    panel.append(node('p','sk-help','Tu widget muestra lo que te envían. Para cambiar el de tu pareja, ve a «Nuestros dibujos» y toca «Poner en su widget». Tu próximo envío lo reemplazará.'),
      node('p','','Versión 20 · Reemplaza el contenido de Dibujitos en Scriptable y guarda. Si ya lo vinculaste, conserva tu código. Para abrir la galería, configura el atajo una sola vez.'),
      script,manual,status,settings,guide,fit);
    // El resultado de copiar el script queda visible aun con la guía cerrada.
    guide.addEventListener('toggle',()=>{
      if(guide.open)copyCode.after(manual,status);else script.after(manual,status);
    });
    modal.addEventListener('close',()=>{code='';manual.value='';},{once:true});
    open('Widget del iPhone',panel);
  }
  $('sk-widget').onclick=widgetSettings;
  document.addEventListener('rincon:tab',event=>{
    if(event.detail!=='dibujos'){loadId++;return;}
    const owner=window.auth?.currentUser?.uid;
    if(owner!==account){account=owner;linked=false;pinned=null;source.hidden=true;wall.replaceChildren();blank();}
    if(!setupScript)loadScript().catch(()=>{});
    showEditor();
  });
  document.addEventListener('rincon:dibujo-recibido',showAlbum);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&here()&&!$('sk-album').hidden&&!modal.open&&!window.scrollY)gallery();
  });
  blank();
})();
