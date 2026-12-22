import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT,base64url} from 'jose';
import {identity,keys,nextMonth,record,send,subscription} from './servicio.js';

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
