// Variables used by Scriptable.
// icon-color: deep-pink; icon-glyph: paint-brush;
// Dibujitos · v21 · Solo imagen. Conserva la vinculación anterior.
const address='https://rincon-avisos.rincon-avisos.workers.dev/widget/';
const option=String(args.widgetParameter||'').trim().toLowerCase();
const inWidget=config.runsInWidget||!!args.widgetAction;
const reader='rincon.dibujitos.v1';
const widget=new ListWidget();
widget.backgroundColor=new Color('#fff4f4');
widget.refreshAfterDate=new Date(Date.now()+5*60*1000);
widget.setPadding(0,0,0,0);
widget.spacing=0;

// Los espaciadores flexibles incluyen en la superficie los márgenes del dibujo.
// La acción se procesa dentro del widget, sin enlaces ni cambios en la galería.
const surface=widget.addStack();
surface.layoutVertically();
surface.setPadding(0,0,0,0);
surface.spacing=0;
surface.backgroundColor=widget.backgroundColor;
if(typeof surface.setAction==='function'){
  surface.setAction('Dibujitos',{id:'solo-imagen'});
}
surface.addSpacer();
function centeredRow(){
  const row=surface.addStack();
  row.layoutHorizontally();
  row.spacing=0;
  row.setPadding(0,0,0,0);
  row.addSpacer();
  return row;
}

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
  const top=centeredRow(),heart=top.addText('♡');
  heart.font=Font.systemFont(32);heart.textColor=new Color('#be305c');top.addSpacer();
  const bottom=centeredRow(),label=bottom.addText(line);
  bottom.setPadding(0,12,0,12);
  label.font=Font.mediumSystemFont(14);label.textColor=new Color('#731e40');
  label.centerAlignText();label.minimumScaleFactor=0.7;
  bottom.addSpacer();
}
function artwork(image){
  // Conservar el PNG original. Scriptable ajusta el tamaño sin volver a dibujarlo.
  surface.backgroundColor=new Color('#ffffff');
  const row=centeredRow();
  if(option==='cubrir'){
    surface.backgroundImage=image;
  }else{
    const picture=row.addImage(image);
    picture.resizable=true;
    picture.applyFittingContentMode();
  }
  row.addSpacer();
}
async function render(){
  const manual=!inWidget;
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
// La vista previa y la vinculación solo se muestran desde el editor.
if(inWidget||(!config.runsWithSiri&&config.runsInApp&&!args.shortcutParameter)){
  let ready=false;
  try{ready=await render();}
  catch(e){
    if(inWidget){caption('Sin conexión. Intentaré de nuevo.');ready=true;}
    else await message('No pude conectar','Revisa tu conexión y vuelve a ejecutar el script.');
  }
  if(ready){
    surface.addSpacer();
    Script.setWidget(widget);
    if(!inWidget)await widget.presentMedium();
  }
}
Script.complete();
