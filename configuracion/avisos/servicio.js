import { createRemoteJWKSet, jwtVerify, base64url } from 'jose';
import { buildPushPayload } from '@block65/webcrypto-web-push';
import tiempo from '../../tiempo.js';

const project='cartasnupi';
const certificates=createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const firestore='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/';
const collections={
  chat:['support_chat','from'], cartas:['cartas','autor'], fotos:['fotos','autor'],
  favoritos:['rincon_likes','by'], capsulas:['rincon_capsules','unlock']
};
export const kinds=[...Object.keys(collections),'aniversario','dibujos'];
export const validId=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,210}$/.test(id);
export async function identity(token,keys=certificates){
  const {payload:p}=await jwtVerify(token,keys,{
    issuer:'https://securetoken.google.com/'+project,audience:project,algorithms:['RS256'],
    requiredClaims:['exp','iat','auth_time','sub','email']
  });
  const name=['snupi','natito'].find(n=>p.email===n+'@amor.app');
  if(!name || !p.sub || p.sub.length>128 || p.auth_time>Date.now()/1000+30 || p.iat>Date.now()/1000+30)throw Error('Sesión inválida');
  return name;
}
export async function record(token,kind,id,name){
  if(!Object.hasOwn(collections,kind)||!validId(id))return null;
  const [collection,field]=collections[kind];
  // Solo la autoría o la fecha de apertura. Firestore comprueba los permisos del usuario.
  const url=new URL(firestore+collection+'/'+id);
  url.searchParams.set('mask.fieldPaths',field);
  const response=await fetch(url,{headers:{authorization:'Bearer '+token},redirect:'manual'});
  if(!response.ok)return null;
  const doc=await response.json(),value=doc.fields?.[field];
  if(kind==='capsulas'){
    const at=Date.parse(value?.timestampValue);
    return at>Date.now()?{kind,id,at}:null;
  }
  const at=Date.parse(doc.createTime);
  if(value?.stringValue!==name || !(Math.abs(Date.now()-at)<5*60000))return null;
  return {kind,id,at};
}
export function nextMonth(ms){
  const [year,month]=tiempo.day(new Date(ms)).split('-').map(Number);
  for(let i=0;i<2;i++){
    const day=new Date(Date.UTC(year,month-1+i,26)).toISOString().slice(0,10);
    const at=tiempo.instant(day,'19:00').getTime();
    if(at>ms)return at;
  }
}
export async function keys(){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const raw=await crypto.subtle.exportKey('raw',pair.publicKey);
  const {d}=await crypto.subtle.exportKey('jwk',pair.privateKey);
  return {subject:'https://natitox.github.io/feliz-cummiamor/',publicKey:base64url.encode(new Uint8Array(raw)),privateKey:d};
}
export function subscription(sub){
  try{
    if(typeof sub?.endpoint!=='string'||sub.endpoint.length>1800)return null;
    const url=new URL(sub.endpoint);
    const allowed=['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com'];
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||url.pathname.length<3||
       !(allowed.includes(url.hostname)||url.hostname.endsWith('.notify.windows.com')||url.hostname.endsWith('.push.apple.com')))return null;
    const {auth,p256dh}=sub.keys;
    if(!/^[\w-]{22}$/.test(auth)||!/^B[\w-]{86}$/.test(p256dh)||base64url.decode(p256dh)[0]!==4)return null;
    return {endpoint:url.href,keys:{auth,p256dh}};
  }catch{return null;}
}
export async function send(device,kind,vapid){
  try{
    const payload=await buildPushPayload({data:{kind},options:{ttl:kind==='chat'?1800:86400,urgency:'high'}},device.sub,vapid);
    const response=await fetch(device.sub.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(8000)});
    return response.status>=300&&response.status<400?503:response.status;
  }catch{return 503;}
}
