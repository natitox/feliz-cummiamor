'use strict';
window.Stickers=(()=>{
  const {node,button,open,modal,notify}=Rincon;
  const side=384;
  const canvas=()=>{const c=node('canvas');c.width=c.height=side;return c;};
  async function decode(file){
    const {blob}=await PhotoFormats.prepare(file);
    const url=URL.createObjectURL(blob);
    try{
      const img=new Image();img.src=url;await img.decode();return img;
    }finally{URL.revokeObjectURL(url);}
  }
  function store(owner,action,sticker){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open('rincon-stickers',1);
      req.onerror=req.onblocked=()=>reject(Error());
      req.onupgradeneeded=()=>req.result.createObjectStore('local',{keyPath:['owner','id']});
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('local',action==='list'?'readonly':'readwrite');
        const shelf=tx.objectStore('local');
        const query=action==='list'?shelf.getAll(IDBKeyRange.bound([owner,''],[owner,'\uffff'])):
          action==='save'?shelf.put({owner,id:crypto.randomUUID(),src:sticker,created:Date.now()}):shelf.delete([owner,sticker]);
        tx.oncomplete=()=>resolve(query.result);
        tx.onabort=()=>reject(Error());
        db.close();
      };
    });
  }
  function choose(owner,place){
    const valid=el=>modal.open&&el.isConnected&&owner===window.auth.currentUser?.uid;
    function use(item){modal.close();place(item);}
    async function load(source){
      const label=node('p','rc-note','Preparando tu foto…');
      open('Crear sticker',label);
      try{
        if(typeof source==='string'){
          if(!/^(https:|data:image\/|blob:)/.test(source))throw Error();
          const r=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer'});
          if(!r.ok)throw Error();
          source=await r.blob();
        }
        const img=await decode(source);
        if(valid(label))crop(img);
      }catch{
        if(valid(label))open('Crear sticker',node('p','rc-note','No pudimos recortar esa foto. Prueba con otra del carrete.'),button('Volver',shelf));
      }
    }
    function album(){
      const grid=node('div','st-album');
      document.querySelectorAll('#album-grid .album-item img').forEach(photo=>{
        const pick=button('',()=>load(photo.src),'st-tile');
        const thumb=node('img');thumb.src=photo.src;thumb.alt=photo.alt||'Foto del álbum';thumb.loading='lazy';
        pick.append(thumb);grid.append(pick);
      });
      if(!grid.children.length)grid.append(node('p','rc-note','Todavía no hay fotos disponibles.'));
      open('Nuestro álbum',button('Volver a stickers',shelf),grid);
    }
    async function shelf(){
      const file=node('input');file.type='file';file.accept='image/*,.heic,.heif';file.hidden=true;
      file.onchange=()=>{if(file.files[0])load(file.files[0]);};
      const add=node('div','st-sources');
      add.append(button('Mis fotos',()=>file.click(),'rc-primary'),button('Nuestro álbum',album));
      const pack=node('div','st-pack');
      for(const emoji of ['❤️','🐸','🫶','🌷','🐾','💋','🍓','💌','🌙','🧸','🐈','🌼']){
        pack.append(button(emoji,()=>{
          const c=canvas(),p=c.getContext('2d');
          p.font='290px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
          p.textAlign='center';p.textBaseline='middle';p.fillText(emoji,side/2,side/2,side-12);use(c);
        },'st-tile'));
      }
      const saved=node('div','st-saved'),hint=node('p','rc-note','Los stickers que guardes aquí quedan en este dispositivo.');
      open('Stickers',file,node('h3','st-title','Crear con una foto'),add,node('h3','st-title','Para ti'),pack,node('h3','st-title','Mis stickers'),hint,saved);
      try{
        const items=await store(owner,'list');
        if(!valid(saved))return;
        for(const item of items.sort((a,b)=>b.created-a.created)){
          const wrapper=node('div','st-item');
          const img=node('img');img.src=item.src;img.alt='Sticker guardado';
          const pick=button('',async()=>{await img.decode();if(valid(saved))use(img);},'st-tile');
          pick.append(img);
          const remove=button('×',()=>open('¿Eliminar sticker?',node('p','rc-note','Se quitará de este dispositivo. Tus dibujos se conservarán.'),
            button('Eliminar',async()=>{try{await store(owner,'delete',item.id);if(modal.open)shelf();}catch{notify('No se pudo eliminar.');}},'rc-primary'),button('Cancelar',shelf)),'st-delete');
          remove.setAttribute('aria-label','Eliminar sticker guardado');
          wrapper.append(pick,remove);saved.append(wrapper);
        }
      }catch{hint.textContent='No hay almacenamiento local disponible. Puedes seguir creando stickers.';}
    }
    function crop(img){
      const c=canvas(),ctx=c.getContext('2d'),forms=node('div','st-forms');
      let shape='Corazón',x=0,y=0,start=null,limitX=0,limitY=0;
      function render(){
        ctx.clearRect(0,0,side,side);ctx.save();
        const frame=shape==='Polaroid',original=shape==='Original';
        const width=frame?336:side,left=frame?24:0,top=frame?12:0;
        const w=img.naturalWidth,h=img.naturalHeight;
        const scale=(original?Math.min:Math.max)(width/w,width/h);
        limitX=Math.max(0,(w*scale-width)/2);limitY=Math.max(0,(h*scale-width)/2);
        x=Math.max(-limitX,Math.min(limitX,x));y=Math.max(-limitY,Math.min(limitY,y));
        if(frame){
          ctx.fillStyle='#fff';ctx.fillRect(12,0,360,384);
          ctx.strokeStyle='#e9dce0';ctx.strokeRect(12,0,360,384);
        }
        ctx.beginPath();
        if(shape==='Corazón'){
          ctx.moveTo(192,364);ctx.bezierCurveTo(-180,104,84,-82,192,87);
          ctx.bezierCurveTo(300,-82,564,104,192,364);ctx.closePath();
        }else if(shape==='Círculo')ctx.arc(192,192,186,0,2*Math.PI);
        else ctx.rect(left,top,width,width);
        ctx.clip();ctx.drawImage(img,left+(width-w*scale)/2+x,top+(width-h*scale)/2+y,w*scale,h*scale);ctx.restore();
        for(const b of forms.children)b.setAttribute('aria-pressed',String(b.textContent===shape));
      }
      c.className='st-preview';c.setAttribute('aria-label','Vista previa del recorte');
      c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);start={id:e.pointerId,x:e.clientX,y:e.clientY,a:x,b:y};};
      c.onpointermove=e=>{
        if(start?.id!==e.pointerId)return;
        x=start.a+(e.clientX-start.x)*side/c.clientWidth;y=start.b+(e.clientY-start.y)*side/c.clientHeight;render();
      };
      c.onlostpointercapture=()=>{start=null;};
      for(const name of ['Corazón','Círculo','Polaroid','Original']){
        forms.append(button(name,()=>{shape=name;x=y=0;render();},'st-form'));
      }
      render();
      const check=node('input');check.type='checkbox';
      const save=node('label','st-save','Guardar en Mis stickers en este dispositivo');save.prepend(check);
      const add=button('Añadir al dibujo',async()=>{
        add.disabled=true;
        const sticker=canvas();sticker.getContext('2d').drawImage(c,0,0);
        if(check.checked){
          try{await store(owner,'save',sticker.toDataURL());}
          catch{if(valid(c)){check.checked=false;add.disabled=false;notify('No se pudo guardar. Puedes añadirlo sin guardarlo.');}return;}
        }
        if(valid(c))use(sticker);
      },'rc-primary');
      open('Tu sticker',c,node('p','rc-note','Arrastra la foto para ajustar el recorte.'),forms,save,add,button('Elegir otra foto',shelf));
    }
    shelf();
  }
  return {choose,decode};
})();
