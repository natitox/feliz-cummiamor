// Variables used by Scriptable.
// icon-color: deep-pink; icon-glyph: paint-brush;
// Dibujitos · v19 · Nuestro rincón. Conserva la vinculación anterior.
const address='https://rincon-avisos.rincon-avisos.workers.dev/widget/';
const entry='https://natitox.github.io/feliz-cummiamor/';
// También se puede pegar el enlace compartido desde el icono de la app.
const param=String(args.widgetParameter||'').trim();
const option=param.toLowerCase();
const installed=param.startsWith(entry)&&/^([a-zA-Z0-9_-]+\.html)?([?#][^\s]*)?$/.test(param.slice(entry.length))
  ?param:entry;
const home=option==='atajo'?'shortcuts://run-shortcut?name=Cartas%20Nupi'
  :installed.replace(/^https:/,'webapp:');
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
function artwork(image){
  // Conservar el PNG original. Scriptable ajusta el tamaño sin volver a dibujarlo.
  widget.backgroundColor=new Color('#ffffff');
  if(option==='cubrir'){
    widget.backgroundImage=image;
    return;
  }
  const picture=widget.addImage(image);
  picture.resizable=true;
  picture.applyFittingContentMode();
  picture.centerAlignImage();
  // En el formato pequeño se utiliza directamente widget.url.
  if(config.widgetFamily!=='small')picture.url=home;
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
    artwork(image);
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
  if(!config.runsInWidget)await widget.presentMedium();
}
Script.complete();
