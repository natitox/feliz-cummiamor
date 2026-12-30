// Variables used by Scriptable.
// icon-color: deep-pink; icon-glyph: paint-brush;
// Dibujitos · Nuestro rincón. La primera vez, ejecútalo desde Scriptable.
const address='https://rincon-avisos.rincon-avisos.workers.dev/widget/';
// Usa la dirección exacta del icono instalado, sin abrir una pestaña de Safari.
// En Editar widget, Parámetro admite el enlace compartido del icono o «cubrir».
const entry='https://natitox.github.io/feliz-cummiamor/';
const param=String(args.widgetParameter||'').trim();
const installed=param.startsWith(entry)&&/^([a-zA-Z0-9_-]+\.html)?$/.test(param.slice(entry.length))
  ?param:entry+'index.html';
const home=installed.replace(/^https:/,'webapp:');
const reader='rincon.dibujitos.v1';
const widget=new ListWidget();
widget.backgroundColor=new Color('#fff4f4');
widget.url=home;
widget.refreshAfterDate=new Date(Date.now()+5*60*1000);
widget.setPadding(0,0,0,0);

async function call(path,token){
  const r=new Request(address+path);
  r.method='POST';
  r.headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'};
  r.body='{}';
  r.headers['Cache-Control']='no-cache';
  r.timeoutInterval=10;
  r.onRedirect=()=>null;
  const result=await r.loadJSON();
  if(r.response.statusCode===401)return null;
  if(r.response.statusCode!==200)throw Error('Sin conexión');
  return result;
}
async function message(title,description){
  const a=new Alert();a.title=title;a.message=description;a.addAction('Listo');
  await a.presentAlert();
}
async function connect(){
  const a=new Alert();
  a.title='Vincular mi iPhone';
  a.message='En Nuestro rincón, abre Más → Dibujitos → Widget y genera un código para tu cuenta. Pégalo aquí.';
  a.addSecureTextField('Código de un solo uso','');
  a.addAction('Vincular');a.addCancelAction('Cancelar');
  if(await a.presentAlert()===-1)return false;
  const code=a.textFieldValue(0).trim().toLowerCase();
  const data=/^[a-f0-9]{32}$/.test(code)?await call('pair',code):null;
  if(!data||!/^[a-f0-9]{48}$/.test(data.token)){
    await message('Código inválido o vencido','Genera uno nuevo en Dibujitos. El código dura diez minutos.');
    return false;
  }
  Keychain.set(reader,data.token);
  return true;
}
function caption(line){
  widget.setPadding(12,12,12,12);
  widget.addSpacer();
  const heart=widget.addText('♡');
  heart.font=Font.systemFont(32);heart.textColor=new Color('#be305c');heart.centerAlignText();
  const label=widget.addText(line);
  label.font=Font.mediumSystemFont(14);label.textColor=new Color('#731e40');
  label.centerAlignText();label.minimumScaleFactor=0.7;
  widget.addSpacer();
}
// El dibujo es cuadrado. Extendemos el color de los bordes para que el fondo
// llegue a las esquinas de los widgets rectangulares sin deformar la imagen.
function artwork(image,family){
  if(param.toLowerCase()==='cubrir')return image;
  const wide=family==='medium'||family==='extraLarge';
  const w=wide?1344:640,h=family==='large'?680:640;
  const side=wide?604:560,x=(w-side)/2,y=(h-side)/2;
  const canvas=new DrawContext();
  canvas.size=new Size(w,h);canvas.respectScreenScale=false;canvas.opaque=true;
  const box=(x,y,w,h)=>new Rect(x,y,w,h);
  canvas.setFillColor(new Color('#fffaf5'));canvas.fillRect(box(0,0,w,h));
  function strip(source,width,height,dx,dy,sw,sh){
    const c=new DrawContext();
    c.respectScreenScale=false;c.size=new Size(width,height);
    c.drawImageInRect(source,box(dx,dy,sw,sh));return c.getImage();
  }
  canvas.drawImageInRect(image,box(x,y,side,side));
  canvas.drawImageInRect(strip(image,1,side,0,0,side,side),box(0,y,x,side));
  canvas.drawImageInRect(strip(image,1,side,1-side,0,side,side),box(x+side,y,x,side));
  const row=canvas.getImage();
  canvas.drawImageInRect(strip(row,w,1,0,-y,w,h),box(0,0,w,y));
  canvas.drawImageInRect(strip(row,w,1,0,1-y-side,w,h),box(0,y+side,w,y));
  return canvas.getImage();
}
async function render(){
  const manual=!config.runsInWidget;
  const link=!Keychain.contains(reader)||(manual&&args.queryParameters?.vincular==='1');
  if(link){
    if(!manual){caption('Vincula tu cuenta en Scriptable');return true;}
    if(!await connect())return false;
  }
  const key=Keychain.get(reader),reply=await call('latest',key);
  if(!reply){
    if(Keychain.contains(reader)&&Keychain.get(reader)===key)Keychain.remove(reader);
    caption('Vuelve a vincular tu iPhone');
  }else if(reply.latest){
    const image=Image.fromData(Data.fromBase64String(reply.latest.image));
    if(!image)throw Error('No se pudo cargar');
    try{widget.backgroundImage=artwork(image,config.widgetFamily||'small');}
    catch{widget.backgroundImage=image;}
    widget.backgroundColor=new Color('#fffaf5');
  }else caption('Aquí llegará tu primer dibujito');
  return true;
}
let ready=false;
try{ready=await render();}
catch(e){
  if(config.runsInWidget){caption('Sin conexión. Intentaré de nuevo.');ready=true;}
  else await message('No pude conectar','Revisa tu conexión y vuelve a ejecutar el script.');
}
if(ready){
  Script.setWidget(widget);
  if(!config.runsInWidget)await widget.presentSmall();
}
Script.complete();
