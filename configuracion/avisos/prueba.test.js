import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Sketchbook} from './dibujos.js';
import {generateKeyPair,SignJWT,base64url} from 'jose';
import {identity,keys,nextMonth,record,send,subscription} from './servicio.js';

test('Widget de lectura individual, canje único, vencimiento y baja',async()=>{
  const db=new DatabaseSync(':memory:');
  try{
    const book=new Sketchbook({exec:(sql,...args)=>{
      const rows=db.prepare(sql).all(...args);
      return {toArray:()=>rows};
    }});
    const manage=(user,action)=>book.manage(user,{action});
    const code=async user=>(await manage(user,'drawPair')).data.code;
    const link=async user=>(await book.widget('pair',await code(user))).data.token;
    const latest=key=>book.widget('latest',key);
    const expired=await code('natito');
    db.exec('UPDATE readers SET expires=0');
    assert.equal((await book.widget('pair',expired)).status,401);
    const invite=await code('snupi');
    const token=(await book.widget('pair',invite)).data.token;
    assert.equal((await book.widget('pair',invite)).status,401);
    assert.equal((await latest(token)).data.latest,null);
    for(const name of ['natito','snupi']){
      db.prepare('INSERT INTO drawings(author,ref,created,image) VALUES(?,?,?,?)').run(name,crypto.randomUUID(),Date.now(),name);
    }
    const other=await link('natito');
    const resume=async name=>(await manage(name,'drawResume')).data.open;
    assert.equal(await resume('snupi'),false);
    assert.equal((await book.widget('open',invite)).status,401);
    assert.equal((await book.widget('open',token)).data.open,true);
    assert.equal(await resume('natito'),false);
    await latest(token);
    assert.equal(await resume('snupi'),true);
    assert.equal(await resume('snupi'),false);
    await book.widget('open',token);
    db.exec('UPDATE widget_open SET expires=0');
    assert.equal(await resume('snupi'),false);
    assert.equal((await latest(token)).data.latest.image,'natito');
    assert.equal((await latest(other)).data.latest.image,'snupi');
    const [mine,theirs]=(await manage('snupi','drawList')).data.rows;
    assert.equal(theirs.ref,null);
    const place=(user,row)=>book.manage(user,{action:'drawPlace',n:row?.n??0,ref:row?.ref});
    const own=(await manage('natito','drawList')).data.rows[1];
    assert.equal((await book.manage('natito',{action:'drawPin',n:mine.n,created:mine.created})).status,400);
    assert.equal((await place('natito',mine)).status,404);
    assert.equal((await place('snupi',theirs)).status,400);
    db.prepare('INSERT INTO drawings(author,ref,created,image) VALUES(?,?,?,?)').run('snupi',crypto.randomUUID(),0,'nuevo');
    assert.equal((await latest(other)).data.latest.image,'nuevo');
    assert.equal((await place('snupi',mine)).data.placed.n,mine.n);
    assert.equal((await latest(other)).data.latest.image,'snupi');
    assert.equal((await latest(token)).data.latest.image,'natito');
    assert.equal((await manage('natito','drawList')).data.placed,null);
    assert.equal((await place('snupi')).data.placed,null);
    assert.equal((await latest(other)).data.latest.image,'nuevo');
    await place('snupi',mine);
    await place('natito',own);
    const bytes=Buffer.alloc(96);
    bytes.write('89504e470d0a1a0a','hex');bytes.write('IHDR',12);
    bytes.writeUInt32BE(320,16);bytes.writeUInt32BE(320,20);bytes.write('IEND',88);
    const send={action:'drawSend',id:crypto.randomUUID(),image:bytes.toString('base64')};
    assert.equal((await book.manage('snupi',send)).data.added,true);
    assert.equal((await latest(other)).data.latest.image,send.image);
    assert.equal((await manage('snupi','drawList')).data.placed,null);
    assert.equal((await manage('natito','drawList')).data.placed.n,own.n);
    await place('snupi',mine);
    assert.equal((await book.manage('snupi',send)).data.added,false);
    assert.equal((await latest(other)).data.latest.image,'snupi');
    const remove={action:'drawDelete',n:mine.n,ref:mine.ref};
    assert.equal((await book.manage('natito',remove)).status,404);
    assert.equal((await book.manage('snupi',{...remove,ref:crypto.randomUUID()})).status,404);
    assert.equal((await latest(other)).data.latest.image,'snupi');
    assert.equal((await book.manage('snupi',remove)).data.deleted,true);
    assert.equal((await latest(token)).data.latest.image,'natito');
    assert.equal((await latest(other)).data.latest.image,send.image);
    assert.equal((await manage('snupi','drawList')).data.placed,null);
    assert.equal((await book.manage('snupi',remove)).status,404);
    await book.widget('open',token);
    const next=await link('snupi');
    assert.equal(await resume('snupi'),false);
    assert.equal((await book.widget('open',token)).status,401);
    assert.equal((await latest(next)).data.latest.image,'natito');
    assert.equal((await latest(token)).status,401);
    await book.widget('open',next);
    await manage('snupi','drawRevoke');
    assert.equal(await resume('snupi'),false);
    assert.equal((await book.widget('open',next)).status,401);
    assert.equal((await latest(next)).status,401);
    assert.equal((await latest(other)).status,200);
    assert.equal((await manage('nadie','drawList')).status,403);
    assert.equal((await manage('natito','drawSend')).status,400);
  }finally{db.close();}
});

test('Comprueba la firma, el proyecto y el usuario antes de elegir al destinatario', async()=>{
  const pair=await generateKeyPair('RS256');
  async function sign(name,aud='cartasnupi'){
    return new SignJWT({email:name+'@amor.app',auth_time:Math.floor(Date.now()/1000)})
      .setAudience(aud).setIssuer('https://securetoken.google.com/cartasnupi').setProtectedHeader({alg:'RS256'})
      .setSubject('usuario').setIssuedAt().setExpirationTime('3m').sign(pair.privateKey);
  }
  for(const name of ['natito','snupi'])assert.equal(await identity(await sign(name),pair.publicKey),name);
  await assert.rejects(identity(await sign('otra'),pair.publicKey));
  await assert.rejects(identity(await sign('snupi','otro'),pair.publicKey));
});
test('El 26 a las 19 en Valdivia, con horario de verano, invierno y cambio de año',()=>{
  for(const [before,after] of [['2026-12-26T22:00:00Z','2027-01-26T22:00:00Z'],['2026-06-26T22:59:00Z','2026-06-26T23:00:00Z']])
    assert.equal(nextMonth(Date.parse(before)),Date.parse(after));
});
test('Rechaza destinatarios arbitrarios y cifra el aviso para el dispositivo',async t=>{
  const vapid=await keys();
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const sub={endpoint:'https://web.push.apple.com/prueba',keys:{
    auth:base64url.encode(crypto.getRandomValues(new Uint8Array(16))),
    p256dh:base64url.encode(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))
  }};
  assert.deepEqual(subscription(sub),sub);
  for(const endpoint of ['http://web.push.apple.com/xxx','https://web.push.apple.com.otra.test/abc','https://localhost/abc'])assert.equal(subscription({...sub,endpoint}),null);
  t.mock.method(globalThis,'fetch',async(url,req)=>{
    assert.equal(url,sub.endpoint);
    assert.equal(req.headers['content-encoding'],'aes128gcm');
    assert.equal(req.redirect,'manual');
    assert.ok(!Buffer.from(req.body).includes('cartas'));
    return new Response('',{status:201});
  });
  assert.equal(await send({sub},'cartas',vapid),201);
});
test('Solo consulta el campo indispensable del documento correcto', async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    const field=url.searchParams.get('mask.fieldPaths');
    assert.ok(['autor','from','by','unlock'].includes(field));
    const value=field==='unlock'?{timestampValue:new Date(Date.now()+60000).toISOString()}:{stringValue:'natito'};
    return Response.json({fields:{[field]:value},createTime:new Date().toISOString()});
  });
  for(const kind of ['chat','cartas','fotos','favoritos','capsulas'])assert.equal((await record('prueba',kind,'abc','natito')).kind,kind);
  assert.equal(await record('prueba','chat','abc','snupi'),null);
  assert.equal(await record('prueba','capsulas','abc/private/message','snupi'),null);
});
