'use strict';
// Solo la pareja puede emitir o revocar el enlace. El lector de iOS solo recibe títulos y fechas.
const {onRequest}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const {randomBytes}=require('node:crypto');
const {anniversary,calendar}=require('./tiempo.js');
initializeApp();
const db=getFirestore();
const region='southamerica-east1';
const project=process.env.GCLOUD_PROJECT;
exports.calendarioRincon=onRequest({region,cors:['https://natitox.github.io'],maxInstances:3},async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  res.set('X-Robots-Tag','noindex');
  const config=await db.doc('rincon_config/pareja').get();
  if(!config.exists)return res.sendStatus(503);
  const {natito,snupi}=config.data();
  const members=[natito,snupi].filter(v=>typeof v==='string'&&v);
  const records=db.collection('rincon_subs');
  if(req.method==='POST'){
    let account;
    try{account=await getAuth().verifyIdToken((req.get('Authorization')||'').replace(/^Bearer /,''),true);}
    catch{ return res.sendStatus(401); }
    if(!members.includes(account.uid))return res.sendStatus(403);
    const ref=records.doc(account.uid);
    if(req.body?.revoke===true){await ref.delete();return res.sendStatus(204);}
    const key=await db.runTransaction(async tx=>{
      const old=await tx.get(ref);
      if(old.exists)return old.get('key');
      const token=randomBytes(32).toString('hex');tx.set(ref,{key:token});return token;
    });
    return res.json({url:'https://'+region+'-'+project+'.cloudfunctions.net/calendarioRincon/'+key+'.ics'});
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return res.sendStatus(405);
  const match=/^\/([a-f0-9]{64})\.ics$/.exec(req.path);
  if(!match)return res.sendStatus(404);
  const owner=await records.where('key','==',match[1]).limit(1).get();
  if(owner.empty||!members.includes(owner.docs[0].id))return res.sendStatus(404);
  const events=await db.collection('rincon_dates').get();
  const items=events.docs.map(d=>({id:d.id,title:d.get('title'),date:d.get('date'),annual:d.get('annual')}));
  res.set('Content-Type','text/calendar; charset=utf-8');
  res.set('Content-Disposition','inline; filename="Nuestro-rincon.ics"');
  return res.send(calendar([anniversary,...items]));
});
