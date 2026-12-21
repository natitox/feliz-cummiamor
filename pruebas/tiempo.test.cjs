const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../tiempo.js');

test('Hora civil de Valdivia, meses y aniversario',()=>{
  for(const [iso,expected] of [
    ['2026-03-26T21:59:59Z',[0,0,0,0,0,0]],
    ['2026-03-26T22:00:00Z',[0,0,0,0,0,0]],
    ['2026-04-26T23:00:00Z',[0,1,0,0,0,0]],
    ['2026-12-20T22:05:11Z',[0,8,24,0,5,11]],
    ['2027-03-26T22:00:00Z',[1,0,0,0,0,0]]
  ]) assert.deepEqual(T.elapsed(new Date(iso)),expected);
  assert.equal(T.instant('2026-03-26','19:00').toISOString(),'2026-03-26T22:00:00.000Z');
  assert.equal(T.instant('2026-07-26','19:00').toISOString(),'2026-07-26T23:00:00.000Z');
});

test('La próxima fecha respeta el año y los años bisiestos',()=>{
  assert.equal(T.upcoming([],'2027-03-26')[0].next,'2027-03-26');
  assert.equal(T.upcoming([],'2027-03-27')[0].next,'2028-03-26');
  assert.equal(T.upcoming([{date:'2024-02-29',annual:true}],'2027-12-31')[0].next,'2028-02-29');
});

test('iCalendar con texto Unicode y eventos anuales de día completo',()=>{
  const ics=T.calendar([T.anniversary,{title:'Picnic, con café y muchas\nfotos ♥'.repeat(6),id:'ejemplo',date:'2026-12-31'}]);
  assert(ics.includes('DTEND;VALUE=DATE:20270101'));
  assert(ics.includes('DTSTART;VALUE=DATE:20260326'));
  assert(ics.includes('RRULE:FREQ=YEARLY'));
  assert(ics.includes('Picnic\\, con'));
  assert(ics.endsWith('END:VCALENDAR\r\n'));
  assert(ics.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});
