import { DurableObject } from 'cloudflare:workers';
import { Sketchbook } from './dibujos.js';
import { identity, keys, subscription, record, send, kinds, nextMonth } from './servicio.js';

const origin='https://natitox.github.io';
const cors={
  'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'3600',
  'Cache-Control':'no-store',Vary:'Origin'
};
const reply=(status,data={})=>Response.json(data,{status,headers:cors});
export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname;
    if(path==='/health' && request.method==='GET')return reply(200,{service:'rincon-avisos',version:7});
    if(path==='/widget/pair'||path==='/widget/latest'||path==='/widget/open'){
      if(request.method!=='POST')return reply(405);
      const key=request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{32}|[a-f0-9]{48})$/)?.[1];
      if(!key)return reply(401);
      try{
        const result=await env.BUZON.getByName('pareja').widget(path.slice(8),key);
        return reply(result.status,result.data);
      }catch{return reply(503);}
    }
    if(request.headers.get('origin')!==origin || path!=='/v1')return reply(403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(request.method!=='POST'||!request.headers.get('content-type')?.startsWith('application/json'))return reply(405);
    if(Number(request.headers.get('content-length'))>181000)return reply(413);
    const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if(!token)return reply(401);
    let name;
    try{name=await identity(token);}catch{return reply(401);}
    try{
      const text=await request.text();
      if(text.length>181000)return reply(413);
      const body=JSON.parse(text);
      const box=env.BUZON.getByName('pareja');
      if(['photoSave','photoList','photoOpen','photoCancel'].includes(body?.action)){
        const result=await box.photo(name,body);
        return reply(result.status,result.data);
      }
      if(['drawSend','drawList','drawPlace','drawDelete','drawPair','drawRevoke','drawResume'].includes(body?.action)){
        const result=await box.draw(name,body);
        return reply(result.status,result.data);
      }
      if(text.length>5000)return reply(413);
      if(body.action==='key')return reply(200,{key:await box.publicKey()});
      if(body.action==='event'){
        const event=await record(token,body.kind,body.id,name);
        if(!event)return reply(403);
        const ok=await box.notice(name,event);
        return reply(ok?200:503);
      }
      if(!['save','disable','test'].includes(body.action))return reply(400);
      const sub=subscription(body.subscription);
      if(!sub)return reply(400);
      const prefs=kinds.filter(k=>body.prefs?.[k]===true);
      return reply(await box.device(name,body.action,sub,prefs));
    }catch{return reply(503);}
  }
};

// Un solo buzón para la pareja. Ni el token de sesión ni el texto del mensaje se persisten.
export class Buzon extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.store=ctx.storage;
    this.sql=ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS instant_photos (id TEXT PRIMARY KEY, author TEXT NOT NULL, expires INTEGER NOT NULL, image TEXT NOT NULL)');
    this.sketchbook=new Sketchbook(ctx.storage.sql);
    ctx.blockConcurrencyWhile(async()=>{
      this.state=await this.store.get('v1');
      if(!this.state){
        this.state={vapid:await keys(),devices:[],pending:[],recent:[],month:0};
        await this.store.put('v1',this.state);
      }
    });
  }
  publicKey(){return this.state.vapid.publicKey;}
  async widget(action,token){return this.sketchbook.widget(action,token);}
  async draw(name,body){
    const result=await this.sketchbook.manage(name,body);
    if(result.data.added)this.ctx.waitUntil(this.deliver('dibujos',name));
    return result;
  }
  async photo(name,{action,id,image}){
    const now=Date.now();
    this.sql.exec('DELETE FROM instant_photos WHERE expires<=?',now);
    if(action==='photoList'){
      return {status:200,data:{photos:this.sql.exec('SELECT id,author,expires FROM instant_photos').toArray()}};
    }
    if(action==='photoSave'){
      if(typeof image!=='string'||image.length<100||image.length>175000||image.length%4||
        !image.startsWith('/9j/')||!/^[A-Za-z0-9+/]+={0,2}$/.test(image))return {status:400};
      if(this.sql.exec('SELECT count(*) AS n FROM instant_photos WHERE author=?',name).one().n>=30)return {status:429};
      const key=crypto.randomUUID();
      this.sql.exec('INSERT INTO instant_photos VALUES(?,?,?,?)',key,name,now+86400000,image);
      await this.persist();
      return {status:200,data:{id:key}};
    }
    if(typeof id!=='string'||id.length!==36)return {status:400};
    if(action==='photoCancel'){
      this.sql.exec('DELETE FROM instant_photos WHERE id=? AND author=?',id,name);
      return {status:200,data:{}};
    }
    if(action!=='photoOpen')return {status:400};
    // La lectura y el borrado son una sola operación, incluso con dos teléfonos.
    const other=name==='snupi'?'natito':'snupi';
    const [photo]=this.sql.exec('DELETE FROM instant_photos WHERE id=? AND author=? AND expires>? RETURNING image',id,other,now).toArray();
    return photo?{status:200,data:photo}:{status:410};
  }
  async persist(){
    const s=this.state;
    if(!s.devices.some(d=>d.prefs.includes('aniversario')))s.month=0;
    else if(!s.month)s.month=nextMonth(Date.now());
    const firstPhoto=this.sql.exec('SELECT min(expires) AS at FROM instant_photos').one().at;
    const next=s.pending.reduce((t,e)=>Math.min(t,e.at),Math.min(s.month||Infinity,firstPhoto||Infinity));
    await Promise.all([this.store.put('v1',s),Number.isFinite(next)?this.store.setAlarm(next):this.store.deleteAlarm()]);
  }
  async device(name,action,sub,prefs){
    const devices=this.state.devices;
    const i=devices.findIndex(d=>d.sub.endpoint===sub.endpoint);
    const d=devices[i];
    if(d && (d.name!==name||d.sub.keys.auth!==sub.keys.auth||d.sub.keys.p256dh!==sub.keys.p256dh))return 403;
    if(action==='test'){
      if(!d)return 404;
      if(Date.now()-d.last<5000)return 429;
      d.last=Date.now();
      await this.persist();
      const status=await send(d,'prueba',this.state.vapid);
      if(status===404||status===410){await this.expire(d);return 410;}
      return status>=200&&status<300?200:503;
    }
    if(action==='disable'){
      if(d)devices.splice(i,1);
    }else if(d)d.prefs=prefs;
    else{
      devices.push({name,sub,prefs,last:0});
      if(devices.filter(item=>item.name===name).length>8)devices.splice(devices.findIndex(item=>item.name===name),1);
    }
    await this.persist();
    return 200;
  }
  async expire(device){
    const devices=this.state.devices;
    const i=devices.indexOf(device);
    if(i>=0){devices.splice(i,1);await this.persist();}
  }
  async deliver(kind,except){
    const results=await Promise.all(this.state.devices.filter(d=>d.name!==except&&d.prefs.includes(kind)).map(async d=>{
      const code=await send(d,kind,this.state.vapid);
      if(code===404||code===410)await this.expire(d);
      return code;
    }));
    return !results.some(code=>code===429||code>=500);
  }
  async notice(name,event){
    const {kind,id,at}=event,s=this.state;
    if(kind==='capsulas'){
      if(!s.pending.some(item=>item.id===id)){
        s.pending.push({id,at});
        await this.persist();
      }
      return true;
    }
    const key=[kind,id,at].join('/');
    s.recent=s.recent.filter(item=>item.at>Date.now()-300000);
    if(s.recent.some(item=>item.key===key))return true;
    s.recent.push({key,at:Date.now()});
    await this.persist();
    const ok=await this.deliver(kind,name);
    if(!ok){
      s.recent=s.recent.filter(item=>item.key!==key);
      await this.persist();
    }
    return ok;
  }
  async alarm(){
    const s=this.state,now=Date.now();
    this.sql.exec('DELETE FROM instant_photos WHERE expires<=?',now);
    const due=s.pending.filter(item=>item.at<=now);
    const month=s.month&&s.month<=now?s.month:0;
    if(due.length && !(await this.deliver('capsulas')))throw Error('Reintentar cápsula');
    if(due.length)s.pending=s.pending.filter(item=>!due.includes(item));
    if(month){
      if(!(await this.deliver('aniversario')))throw Error('Reintentar aniversario');
      s.month=nextMonth(Date.now());
    }
    await this.persist();
  }
}
