'use strict';

// En todo el recorrido, "hoy" y los aniversarios siguen la hora civil de Valdivia.
(function (global) {
  const zone = 'America/Santiago';
  const pad = n => String(n).padStart(2,'0');
  const civil = new Intl.DateTimeFormat('en-GB', {
    timeZone:zone, year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
  });
  function parts(date) {
    const values = Object.fromEntries(civil.formatToParts(date).map(p => [p.type,Number(p.value)]));
    return [values.year,values.month,values.day,values.hour,values.minute,values.second];
  }
  function day(date = new Date()) { return parts(date).slice(0,3).map(pad).join('-'); }
  function instant(date, time = '00:00') {
    const start = Date.parse(date+'T'+time+':00Z');
    if (!Number.isFinite(start)) throw Error('Revisa la fecha y la hora.');
    let ms = start;
    for(let i=0;i<4;i++) {
      const [y,m,d,h,min,s] = parts(new Date(ms));
      const diff = start-Date.UTC(y,m-1,d,h,min,s);
      if(!diff) return new Date(ms);
      ms += diff;
    }
    throw Error('Esa hora coincide con el cambio de horario en Chile. Elige otra.');
  }
  function elapsed(now = new Date()) {
    const [year,month,date,hour] = parts(now);
    let months = (year-2026)*12+month-3;
    if(date<26 || (date===26 && hour<19)) months--;
    if(months<0) return [0,0,0,0,0,0];
    const base = new Date(Date.UTC(2026,2+months,26));
    let days = (Date.UTC(year,month-1,date)-base.getTime())/86400000 - (hour<19?1:0);
    const last = new Date(base.getTime()+days*86400000).toISOString().slice(0,10);
    // Las jornadas de cambio de horario duran 23 o 25 horas.
    const seconds = Math.floor((now-instant(last,'19:00'))/1000);
    return [Math.floor(months/12),months%12,days,Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60];
  }
  const anniversary = {id:'aniversario', title:'Nuestro aniversario', date:'2026-03-26', annual:true};
  function upcoming(items, today=day()) {
    return [anniversary,...items].map(item=>{
      let next = item.date;
      if(item.annual) {
        let y=Math.max(Number(today.slice(0,4)),Number(next.slice(0,4)));
        do { next=y++ +item.date.slice(4); }
        while(next<today || new Date(next+'T12:00:00Z').toISOString().slice(0,10)!==next);
      }
      return {...item,next};
    }).sort((a,b)=>a.next.localeCompare(b.next));
  }
  const icalText = value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
  function fold(text) {
    let line='',result='',bytes=0;
    const encoder=new TextEncoder();
    for(const c of text) {
      const n=encoder.encode(c).length;
      if(bytes+n>75){result+=line+'\r\n';line=' ';bytes=1;}
      line+=c;bytes+=n;
    }
    return result+line;
  }
  function calendar(items, at=new Date()) {
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nuestro Rincon//Fechas//ES','CALSCALE:GREGORIAN','X-WR-CALNAME:Nuestro rincón'];
    const stamp=at.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    for(const item of items) {
      const end=new Date(Date.parse(item.date+'T00:00:00Z')+86400000).toISOString().slice(0,10);
      lines.push('BEGIN:VEVENT','UID:'+item.id+'@natitox.github.io','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+item.date.replace(/-/g,''),'DTEND;VALUE=DATE:'+end.replace(/-/g,''),
        'SUMMARY:'+icalText(item.title));
      if(item.annual) lines.push('RRULE:FREQ=YEARLY');
      lines.push('TRANSP:TRANSPARENT','END:VEVENT');
    }
    return lines.concat('END:VCALENDAR','').map(fold).join('\r\n');
  }
  const api={zone,pad,instant,day,elapsed,upcoming,calendar,anniversary};
  if(typeof module==='object' && module.exports) module.exports=api;
  else global.Tiempo=api;
})(globalThis);
