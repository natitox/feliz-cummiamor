// Cada pareja tiene su propio buzón. La identidad se obtiene de Firebase, nunca del cuerpo.
const other=name=>name==='natito'?'snupi':'natito';
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const ok=data=>({status:200,data}),fail=status=>({status,data:{}});
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
export function validImage(data){
  if(typeof data!=='string'||data.length>180000||data.length<100||data.length%4||!/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(data))return false;
  const bytes=atob(data.slice(0,32));
  const size=offset=>[0,1,2,3].reduce((n,i)=>n*256+bytes.charCodeAt(offset+i),0);
  return bytes.slice(12,16)==='IHDR'&&size(16)===size(20)&&[320,480,640].includes(size(16))&&atob(data.slice(-16)).slice(-8,-4)==='IEND';
}
export class Sketchbook {
  constructor(sql){
    this.sql=sql;
    sql.exec('CREATE TABLE IF NOT EXISTS drawings (n INTEGER PRIMARY KEY, author TEXT NOT NULL, ref TEXT NOT NULL, created INTEGER NOT NULL, image TEXT NOT NULL, UNIQUE(author,ref))');
    sql.exec('CREATE INDEX IF NOT EXISTS idx_draw_author ON drawings(author,n DESC)');
    sql.exec('CREATE TABLE IF NOT EXISTS widget_sent (author TEXT PRIMARY KEY, ref TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS readers (owner TEXT PRIMARY KEY, code TEXT, expires INTEGER, access TEXT)');
    sql.exec('CREATE TABLE IF NOT EXISTS widget_open (owner TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  }
  one(query,...params){return this.sql.exec(query,...params).toArray()[0];}
  chosen(author){
    return this.one('SELECT d.n,d.created FROM drawings d JOIN widget_sent w ON w.ref=d.ref AND w.author=d.author WHERE d.author=?',author)||null;
  }
  async manage(name,body){
    if(name!=='natito'&&name!=='snupi')return fail(403);
    const now=Date.now();
    switch(body.action){
      case 'drawResume': {
        const row=this.one('DELETE FROM widget_open WHERE owner=? RETURNING expires',name);
        return ok({open:!!row&&row.expires>now});
      }
      case 'drawList': {
        const before=body.before??Number.MAX_SAFE_INTEGER;
        if(!Number.isSafeInteger(before)||before<=0)return fail(400);
        const rows=this.sql.exec('SELECT n,author,created,image,CASE WHEN author=? THEN ref END AS ref FROM drawings WHERE n<? ORDER BY n DESC LIMIT 9',name,before).toArray();
        const linked=!!this.one('SELECT owner FROM readers WHERE owner=? AND access IS NOT NULL',name);
        return ok({rows:rows.slice(0,8),more:rows.length>8,linked,placed:this.chosen(name)});
      }
      case 'drawPlace': {
        if(body.n===0){
          this.sql.exec('DELETE FROM widget_sent WHERE author=?',name);
          return ok({placed:null});
        }
        if(!Number.isSafeInteger(body.n)||body.n<1||!validId(body.ref))return fail(400);
        const row=this.one('SELECT ref FROM drawings WHERE n=? AND ref=? AND author=?',body.n,body.ref,name);
        if(!row)return fail(404);
        this.sql.exec('INSERT INTO widget_sent(author,ref) VALUES(?,?) ON CONFLICT(author) DO UPDATE SET ref=excluded.ref',name,row.ref);
        return ok({placed:this.chosen(name)});
      }
      case 'drawDelete': {
        // SQLite puede reutilizar n al borrar el último dibujo. La referencia evita borrar uno nuevo por error.
        if(!Number.isSafeInteger(body.n)||body.n<=0||!validId(body.ref))return fail(400);
        const row=this.one('DELETE FROM drawings WHERE author=? AND n=? AND ref=? RETURNING n',name,body.n,body.ref);
        if(row)this.sql.exec('DELETE FROM widget_sent WHERE author=? AND ref=?',name,body.ref);
        return row?ok({deleted:true}):fail(404);
      }
      case 'drawSend': {
        if(!validId(body.id)||!validImage(body.image))return fail(400);
        const old=this.one('SELECT n FROM drawings WHERE author=? AND ref=?',name,body.id);
        if(old)return ok({n:old.n,added:false});
        if(this.one('SELECT created FROM drawings WHERE author=? ORDER BY n DESC LIMIT 1',name)?.created>now-3000)return fail(429);
        const {n}=this.one('INSERT INTO drawings(author,ref,created,image) VALUES(?,?,?,?) RETURNING n',name,body.id,now,body.image);
        // Solo un envío nuevo reemplaza la elección del destinatario. Un reintento no la cambia.
        this.sql.exec('DELETE FROM widget_sent WHERE author=?',name);
        return ok({n,added:true});
      }
      case 'drawPair': {
        const code=secret().slice(0,32), hash=await digest(code);
        this.sql.exec('INSERT INTO readers(owner,code,expires) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET code=excluded.code,expires=excluded.expires',name,hash,now+600000);
        return ok({code});
      }
      case 'drawRevoke':
        this.sql.exec('DELETE FROM widget_open WHERE owner=?',name);
        this.sql.exec('DELETE FROM readers WHERE owner=?',name);
        return ok({});
      default:return fail(400);
    }
  }
  async widget(action,key){
    if(typeof key!=='string'||!(/^[a-f0-9]{32}$/.test(key)&&action==='pair'||/^[a-f0-9]{48}$/.test(key)&&(action==='latest'||action==='open')))return fail(401);
    const hash=await digest(key);
    if(action==='pair'){
      const token=secret(),access=await digest(token);
      // El canje, el consumo del código y la baja del lector anterior son una operación.
      const row=this.one('UPDATE readers SET code=NULL,expires=NULL,access=? WHERE code=? AND expires>? RETURNING owner',access,hash,Date.now());
      if(row)this.sql.exec('DELETE FROM widget_open WHERE owner=?',row.owner);
      return row?ok({token}):fail(401);
    }
    const user=this.one('SELECT owner FROM readers WHERE access=?',hash);
    if(!user)return fail(401);
    if(action==='open'){
      this.sql.exec('INSERT OR REPLACE INTO widget_open(owner,expires) VALUES(?,?)',user.owner,Date.now()+25000);
      return ok({open:true});
    }
    const pinned=this.chosen(other(user.owner));
    const latest=pinned?this.one('SELECT n,image FROM drawings WHERE n=? AND author=?',pinned.n,other(user.owner)):
      this.one('SELECT n,image FROM drawings WHERE author=? ORDER BY n DESC LIMIT 1',other(user.owner));
    return ok({latest:latest||null});
  }
}
