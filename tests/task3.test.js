import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../backend/services/task3.js';
import {submitWorkshop,withdrawEntry,settleAllOpenEvents} from '../backend/services/task2.js';

const festival={firstDate:'2027-02-12'};
const OPEN='2027-01-01T00:00:00.000Z', CLOSE='2027-01-11T00:00:00.000Z'; // midpoint Jan 6
const EARLY=new Date('2027-01-05T00:00:00.000Z'), MID=new Date('2027-01-06T00:00:00.000Z'), LATE=new Date('2027-01-07T00:00:00.000Z');
let seq=0;
function user(id,role='participant',division='A'){return {id,name:id,role,division,email:`${id}@test.local`};}
function event(id,code,over={}){return {id,code,title:code,description:code,format:'workshop',fee:1000,capacity:2,
  registrationOpensAt:OPEN,registrationClosesAt:CLOSE,organizerId:'org1',state:'published',venue:'',imageUrl:'',...over};}
function entry(id,eventId,rosterIds,over={}){return {id,eventId,rosterIds,memberIds:rosterIds,members:rosterIds.map(id=>({id,name:id})),teamName:null,originalRosterIds:rosterIds,originalCaptainId:rosterIds[0],captainId:rosterIds[0],participantId:rosterIds[0],
  division:'A',format:'workshop',status:'Confirmed',submittedAt:OPEN,originalConfirmedAt:OPEN,confirmedAt:OPEN,seq:++seq,...over};}
function state(over={}){seq=0;return {users:[user('admin','admin'),user('org1','organizer'),user('org2','organizer'),
  user('judge1','judge'),user('judge2','judge'),...Array.from({length:24},(_,i)=>user(`p${i+1}`,'participant',['C','A','B'][i%3]))],
  events:[],entries:[],teams:[],invitations:[],notifications:[],venues:[],sessions:[],invoices:[],judgeAssignments:[],...over};}
const admin=s=>s.users.find(u=>u.id==='admin'), org=s=>s.users.find(u=>u.id==='org1'), org2=s=>s.users.find(u=>u.id==='org2');
function venue(s,code='LAB-A',seats=40){return T.createVenue(s,admin(s),{code,name:code+' Room',seats},EARLY);}
function schedule(s,eventId,venueId,day=1,startTime='09:00',endTime='10:00',expectedVersion=0,actor=null){
  return T.scheduleEvent(s,actor||org(s),eventId,{venueId,day,startTime,endTime,expectedVersion},festival,EARLY);}
const throwsStatus=(fn,status)=>assert.throws(fn,e=>e.status===status);

// Public programme
test('program shows published only, awaiting allocation identified',()=>{const s=state({events:[event('e1','A01'),event('e2','A02',{state:'draft'})]});
  const p=T.publicProgram(s,festival,EARLY);assert.equal(p.awaitingAllocation.length,1);assert.equal(p.awaitingAllocation[0].code,'A01');assert.equal(p.days.length,3);});
test('program filters by day and venue',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);schedule(s,'e1',v.id,2);schedule(s,'e2',v.id,3);
  assert.equal(T.publicProgram(s,festival,EARLY,{day:2}).events[0].code,'A01');
  assert.equal(T.publicProgram(s,festival,EARLY,{venue:'LAB-A'}).events.length,2);
  assert.equal(T.publicProgram(s,festival,EARLY,{venue:'NOPE'}).events.length,0);});
test('program remaining places and registration availability',()=>{const s=state({events:[event('e1','A01',{capacity:3})],entries:[entry('n1','e1',['p1'])]});
  const e=T.publicProgram(s,festival,EARLY).awaitingAllocation[0];assert.equal(e.remainingPlaces,2);assert.equal(e.registrationAvailable,true);
  assert.equal(T.publicProgram(s,festival,new Date('2027-02-01')).awaitingAllocation[0].registrationAvailable,false);});
test('participant confirmed sessions in time order, waiting and unscheduled separate',()=>{const s=state({events:[event('e1','A01',{capacity:1}),event('e2','A02',{capacity:1}),event('e3','A03',{capacity:1}),event('e4','A04',{capacity:1})],
  entries:[entry('n1','e1',['p1']),entry('n2','e2',['p1']),entry('n3','e3',['p1']),entry('n9','e4',['p9']),entry('n4','e4',['p1'],{status:'Waiting',confirmedAt:null})]});
  const v=venue(s);schedule(s,'e1',v.id,2,'11:00','12:00');schedule(s,'e2',v.id,1,'13:00','14:00');
  const mine=T.participantSchedule(s,s.users.find(u=>u.id==='p1'),festival,EARLY);
  assert.deepEqual(mine.confirmed.map(x=>x.eventCode),['A02','A01']);assert.equal(mine.unscheduled[0].eventCode,'A03');assert.equal(mine.waiting[0].eventCode,'A04');});

// Invoices and simulated payment
test('early confirmation fee falls 20 percent',()=>{assert.equal(T.discountedFee(1000,'2027-01-05T23:59:59Z',{registrationOpensAt:OPEN,registrationClosesAt:CLOSE}).amountDue,800);});
test('confirmation exactly at midpoint gets no discount',()=>{assert.equal(T.discountedFee(1000,'2027-01-06T00:00:00Z',{registrationOpensAt:OPEN,registrationClosesAt:CLOSE}).amountDue,1000);});
test('late confirmation gets no discount',()=>{assert.equal(T.discountedFee(1000,'2027-01-06T00:00:01Z',{registrationOpensAt:OPEN,registrationClosesAt:CLOSE}).amountDue,1000);});
test('discount rounds to nearest rupee with integer arithmetic',()=>{const ev={registrationOpensAt:OPEN,registrationClosesAt:CLOSE};
  assert.equal(T.discountedFee(106,OPEN,ev).amountDue,85);assert.equal(T.discountedFee(103,OPEN,ev).amountDue,82);assert.equal(T.discountedFee(999,OPEN,ev).amountDue,799);});
test('one invoice per confirmed entry, available before scheduling',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});
  T.syncInvoices(s,EARLY);T.syncInvoices(s,EARLY);assert.equal(s.invoices.length,1);assert.equal(s.invoices[0].amountDue,800);});
test('exactly one invoice after promotion duplicate sync and ensure requests',()=>{const s=state({events:[event('e1','E1')],entries:[entry('n0','e1',['p10']),entry('n1','e1',['p11'],{status:'Waiting',submittedAt:OPEN,originalConfirmedAt:OPEN,confirmedAt:null})]});withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);T.syncInvoices(s,EARLY);T.syncInvoices(s,LATE);const e=s.entries.find(x=>x.id==='n1');T.ensureInvoice(s,e,LATE);T.ensureInvoice(s,e,LATE);assert.equal(s.invoices.filter(i=>i.entryId==='n1').length,1);assert.equal(s.invoices.find(i=>i.entryId==='n1').amountDue,800);});
test('zero fee invoice settles immediately',()=>{const s=state({events:[event('e1','A01',{fee:0})],entries:[entry('n1','e1',['p1'])]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);assert.equal(inv.status,'settled');assert.equal(inv.outstanding,0);});
test('workshop payer is entrant, competition payer is captain',()=>{const s=state({events:[event('e1','A01'),event('e2','C01',{format:'competition'})],
  entries:[entry('n1','e1',['p2']),entry('n2','e2',['p3','p4'],{captainId:'p3'})]});T.syncInvoices(s,EARLY);
  assert.equal(s.invoices.find(i=>i.eventId==='e1').payerId,'p2');assert.equal(s.invoices.find(i=>i.eventId==='e2').payerId,'p3');});
test('simulated payment settles entire outstanding and is idempotent',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);const p1=s.users.find(u=>u.id==='p1');
  const paid=T.payInvoice(s,p1,inv.id,{amount:inv.outstanding,reference:'REF-PAGE1'},EARLY);assert.equal(paid.pendingSubmission.status,'pending');assert.equal(paid.outstanding,800);
  assert.equal(T.payInvoice(s,p1,inv.id,{amount:inv.outstanding,reference:'REF-PAGE1'},EARLY).pendingSubmission.reference,'REF-PAGE1');});
test('partial simulated payment is rejected',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);throwsStatus(()=>T.payInvoice(s,s.users.find(u=>u.id==='p1'),inv.id,{amount:1,reference:'REF-PART'},EARLY),400);});
test('non-payer roster member cannot pay but can view statement',()=>{const s=state({events:[event('e1','A01',{format:'competition'})],entries:[entry('n1','e1',['p1','p2'],{captainId:'p1'})]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);const p2=s.users.find(u=>u.id==='p2');
  assert.equal(T.getInvoice(s,p2,inv.id,EARLY).id,inv.id);throwsStatus(()=>T.payInvoice(s,p2,inv.id,{amount:800,reference:'REF-X'},EARLY),403);});
test('outsider cannot view invoice statement',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);throwsStatus(()=>T.getInvoice(s,s.users.find(u=>u.id==='p9'),inv.id,EARLY),403);});
test('roster keeps statement access after withdrawal',()=>{const s=state({events:[event('e1','A01',{format:'competition'})],entries:[entry('n1','e1',['p1','p2'],{captainId:'p1'})]});
  const inv=T.ensureInvoice(s,s.entries[0],EARLY);s.entries[0].status='Withdrawn';
  assert.equal(T.getInvoice(s,s.users.find(u=>u.id==='p2'),inv.id,EARLY).entryStatus,'Withdrawn');});

// Venues
test('admin creates venue with unique code name positive seats',()=>{const s=state();const v=venue(s,'lab-a',30);assert.equal(v.code,'LAB-A');assert.equal(v.seats,30);});
test('duplicate venue code rejected case-insensitively',()=>{const s=state();venue(s);throwsStatus(()=>venue(s,'lab-a',10),409);});
test('venue seats must be positive whole number',()=>{const s=state();throwsStatus(()=>venue(s,'V1',0),400);throwsStatus(()=>venue(s,'V2',2.5),400);throwsStatus(()=>venue(s,'V3',-1),400);});
test('non-admin cannot create venue',()=>{const s=state();throwsStatus(()=>T.createVenue(s,org(s),{code:'V1',name:'V',seats:10},EARLY),403);});
test('venue update preserves allocation when seats still enough',()=>{const s=state({events:[event('e1','A01',{capacity:10})]});const v=venue(s,'LAB-A',40);schedule(s,'e1',v.id);
  assert.equal(T.updateVenue(s,admin(s),v.id,{seats:10},EARLY).seats,10);});
test('venue seat reduction below workshop advertised places rejected',()=>{const s=state({events:[event('e1','A01',{capacity:10})]});const v=venue(s,'LAB-A',40);schedule(s,'e1',v.id);
  assert.throws(()=>T.updateVenue(s,admin(s),v.id,{seats:9},EARLY),e=>e.status===409&&e.details.affected[0].requiredSeats===10);assert.equal(s.venues[0].seats,40);});
test('competition needs 4 seats per team regardless enrolment',()=>{const s=state({events:[event('e1','C01',{format:'competition',capacity:5})]});const v=venue(s,'LAB-A',19);
  throwsStatus(()=>schedule(s,'e1',v.id),409);const v2=venue(s,'LAB-B',20);assert.equal(schedule(s,'e1',v2.id).session.venueCode,'LAB-B');});
test('venue seat reduction below competition requirement rejected',()=>{const s=state({events:[event('e1','C01',{format:'competition',capacity:5})]});const v=venue(s,'LAB-A',40);schedule(s,'e1',v.id);
  throwsStatus(()=>T.updateVenue(s,admin(s),v.id,{seats:19},EARLY),409);});
test('allocated venue cannot be deleted',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);schedule(s,'e1',v.id);throwsStatus(()=>T.deleteVenue(s,admin(s),v.id),409);});

// Scheduling
test('first allocation notifies confirmed participants',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1','p2'])]});const v=venue(s);
  const out=schedule(s,'e1',v.id);assert.equal(out.firstAllocation,true);assert.equal(out.notified,2);
  assert.equal(s.notifications.filter(n=>n.type==='schedule_allocated').length,2);});
test('move notifies again and increments version',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});const v=venue(s);schedule(s,'e1',v.id);
  const out=schedule(s,'e1',v.id,1,'11:00','12:00',1);assert.equal(out.session.version,2);
  assert.equal(s.notifications.filter(n=>n.type==='schedule_moved').length,1);});
test('scheduled event cannot revert to unscheduled',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);schedule(s,'e1',v.id);
  throwsStatus(()=>T.unscheduleEvent(s,org(s),'e1'),409);
  throwsStatus(()=>T.scheduleEvent(s,org(s),'e1',{venueId:null,day:null,startTime:null,endTime:null,expectedVersion:1},festival,EARLY),400);});
test('invalid festival day rejected',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);throwsStatus(()=>schedule(s,'e1',v.id,4),400);});
test('session must start on hour or half hour',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);throwsStatus(()=>schedule(s,'e1',v.id,1,'09:15','10:00'),400);});
test('session before 09:00 rejected',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);throwsStatus(()=>schedule(s,'e1',v.id,1,'08:30','09:30'),400);});
test('session after 18:00 rejected',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);throwsStatus(()=>schedule(s,'e1',v.id,1,'17:30','18:30'),400);});
test('zero duration rejected, half hour allowed',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);
  throwsStatus(()=>schedule(s,'e1',v.id,1,'09:00','09:00'),400);assert.ok(schedule(s,'e1',v.id,1,'09:00','09:30'));});
test('back-to-back venue sessions allowed',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);
  schedule(s,'e1',v.id,1,'09:00','10:00');assert.ok(schedule(s,'e2',v.id,1,'10:00','11:00'));});
test('venue overlap rejected and original intact',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);schedule(s,'e1',v.id,1,'09:00','10:00');
  assert.throws(()=>schedule(s,'e2',v.id,1,'09:30','10:30'),e=>e.status===409&&e.details.conflicts[0].type==='venue');
  assert.equal(T.sessionForEvent(s,'e2'),null);assert.equal(T.sessionForEvent(s,'e1').startTime,'09:00');});
test('confirmed participant overlap rejected without other roster exposure',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')],
  entries:[entry('n1','e1',['p1','p2']),entry('n2','e2',['p1','p3'])] });const v=venue(s);const v2=venue(s,'LAB-B');schedule(s,'e1',v.id,1,'09:00','10:00');
  try{schedule(s,'e2',v2.id,1,'09:30','10:30');assert.fail();}catch(e){assert.equal(e.status,409);
    const c=e.details.conflicts.find(x=>x.type==='participant');assert.equal(c.entryId,'n2');assert.equal(c.eventCode,'A01');
    assert.equal(JSON.stringify(c).includes('p2'),false);}});
test('assigned judge overlap rejected',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);const v2=venue(s,'LAB-B');
  T.assignJudge(s,org(s),'e1','judge1',EARLY);T.assignJudge(s,org(s),'e2','judge1',EARLY);schedule(s,'e1',v.id,1,'09:00','10:00');
  assert.throws(()=>schedule(s,'e2',v2.id,1,'09:30','10:30'),e=>e.details.conflicts.some(c=>c.type==='judge'));});
test('other organiser cannot schedule owned event',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);
  throwsStatus(()=>schedule(s,'e1',v.id,1,'09:00','10:00',0,org2(s)),403);});
test('obsolete session version rejected even when slot free, current returned',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);schedule(s,'e1',v.id);
  assert.throws(()=>schedule(s,'e1',v.id,2,'09:00','10:00',0),e=>e.status===409&&e.details.currentAllocation.version===1&&e.details.currentAllocation.day===1);});
test('current allocation can be retrieved',()=>{const s=state({events:[event('e1','A01')]});const v=venue(s);schedule(s,'e1',v.id,3,'15:00','16:30');
  const cur=T.currentAllocation(s,'e1',festival);assert.equal(cur.version,1);assert.equal(cur.allocation.date,'2027-02-14');});
test('preview reports conflicts without mutating',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);schedule(s,'e1',v.id);
  const p=T.previewSchedule(s,org(s),'e2',{venueId:v.id,day:1,startTime:'09:30',endTime:'10:30'},festival);
  assert.equal(p.ok,false);assert.equal(T.sessionForEvent(s,'e2'),null);});
test('two organisers racing same venue slot: only one succeeds',()=>{const s=state({events:[event('e1','A01'),event('e2','A02',{organizerId:'org2'})]});const v=venue(s);
  schedule(s,'e1',v.id);throwsStatus(()=>schedule(s,'e2',v.id,1,'09:00','10:00',0,org2(s)),409);assert.equal(s.sessions.length,1);});


// Judge assignments
test('admin or owning organiser assigns judge, duplicate idempotent',()=>{const s=state({events:[event('e1','A01')]});
  T.assignJudge(s,admin(s),'e1','judge1',EARLY);const again=T.assignJudge(s,org(s),'e1','judge1',EARLY);
  assert.equal(again.alreadyAssigned,true);assert.equal(s.judgeAssignments.length,1);});
test('non-judge cannot be assigned',()=>{const s=state({events:[event('e1','A01')]});throwsStatus(()=>T.assignJudge(s,org(s),'e1','p1',EARLY),400);});
test('judge assignment to overlapping scheduled event rejected',()=>{const s=state({events:[event('e1','A01'),event('e2','A02')]});const v=venue(s);const v2=venue(s,'LAB-B');
  schedule(s,'e1',v.id,1,'09:00','10:00');schedule(s,'e2',v2.id,1,'09:30','10:30');T.assignJudge(s,org(s),'e1','judge1',EARLY);
  throwsStatus(()=>T.assignJudge(s,org(s),'e2','judge1',EARLY),409);});
test('judge assignment can be removed',()=>{const s=state({events:[event('e1','A01')]});T.assignJudge(s,org(s),'e1','judge1',EARLY);
  assert.equal(T.removeJudge(s,org(s),'e1','judge1').judges.length,0);});
test('other organiser cannot assign judge',()=>{const s=state({events:[event('e1','A01')]});throwsStatus(()=>T.assignJudge(s,org2(s),'e1','judge1',EARLY),403);});

// Promotion, queue order, allowance, conflicts
test('withdrawal promotes C before A before B regardless submission order',()=>{const s=state({events:[event('e1','A01',{capacity:1})],entries:[
  entry('n0','e1',['p10']),entry('nB','e1',['p3'],{status:'Waiting',division:'B',submittedAt:'2027-01-02T00:00:00Z',confirmedAt:null}),
  entry('nA','e1',['p2'],{status:'Waiting',division:'A',submittedAt:'2027-01-03T00:00:00Z',confirmedAt:null}),
  entry('nC','e1',['p1'],{status:'Waiting',division:'C',submittedAt:'2027-01-04T00:00:00Z',confirmedAt:null})]});
  withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);
  assert.equal(s.entries.find(e=>e.id==='nC').status,'Confirmed');assert.equal(s.entries.find(e=>e.id==='nA').status,'Waiting');});
test('waiting promoted before midpoint gets 20 percent from actual confirmation',()=>{const s=state({events:[event('e1','E1')],entries:[entry('n0','e1',['p10']),entry('n1','e1',['p11'],{status:'Waiting',submittedAt:OPEN,originalConfirmedAt:OPEN,confirmedAt:null})]});withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);const inv=s.invoices.find(i=>i.entryId==='n1');assert.equal(new Date(s.entries.find(e=>e.id==='n1').originalConfirmedAt).toISOString(),EARLY.toISOString());assert.equal(inv.discountPercent,20);assert.equal(inv.amountDue,800);});
test('waiting promoted exactly at midpoint gets no discount',()=>{const s=state({events:[event('e1','E1')],entries:[entry('n0','e1',['p10']),entry('n1','e1',['p11'],{status:'Waiting',submittedAt:OPEN,originalConfirmedAt:OPEN,confirmedAt:null})]});withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',MID);const inv=s.invoices.find(i=>i.entryId==='n1');assert.equal(new Date(s.entries.find(e=>e.id==='n1').originalConfirmedAt).toISOString(),MID.toISOString());assert.equal(inv.discountPercent,0);assert.equal(inv.amountDue,1000);});
test('waiting promoted after midpoint gets no discount despite early submission',()=>{const s=state({events:[event('e1','E1')],entries:[entry('n0','e1',['p10']),entry('n1','e1',['p11'],{status:'Waiting',submittedAt:OPEN,originalConfirmedAt:OPEN,confirmedAt:null})]});withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',LATE);const inv=s.invoices.find(i=>i.entryId==='n1');assert.equal(new Date(s.entries.find(e=>e.id==='n1').originalConfirmedAt).toISOString(),LATE.toISOString());assert.equal(inv.discountPercent,0);assert.equal(inv.amountDue,1000);});
test('existing confirmed entry preserves original confirmation and discount',()=>{const s=state({events:[event('e1','E1')],entries:[entry('n1','e1',['p11'],{status:'Confirmed',submittedAt:OPEN,originalConfirmedAt:EARLY,confirmedAt:EARLY})]});T.syncInvoices(s,LATE);assert.equal(new Date(s.entries[0].originalConfirmedAt).toISOString(),EARLY.toISOString());assert.equal(s.invoices[0].discountPercent,20);assert.equal(s.invoices[0].amountDue,800);});
test('promotion skips schedule-conflicted entry, retains it, promotes eligible',()=>{const s=state({events:[event('e1','A01',{capacity:1}),event('e2','A02')],entries:[
  entry('n0','e1',['p10']),entry('nX','e2',['p1']),
  entry('nC','e1',['p1'],{status:'Waiting',division:'C',confirmedAt:null}),
  entry('nA','e1',['p2'],{status:'Waiting',division:'A',confirmedAt:null})]});
  const v=venue(s);const v2=venue(s,'LAB-B');schedule(s,'e1',v.id,1,'09:00','10:00');schedule(s,'e2',v2.id,1,'09:30','10:30');
  withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);
  assert.equal(s.entries.find(e=>e.id==='nC').status,'Waiting');assert.equal(s.entries.find(e=>e.id==='nA').status,'Confirmed');});
test('promotion respects allowance of 4 confirmed entries',()=>{const events=[event('e1','A01',{capacity:1}),event('e2','A02'),event('e3','A03'),event('e4','A04'),event('e5','A05')];
  const s=state({events,entries:[entry('n0','e1',['p10']),entry('a','e2',['p1']),entry('b','e3',['p1']),entry('c','e4',['p1']),entry('d','e5',['p1']),
  entry('nC','e1',['p1'],{status:'Waiting',division:'C',confirmedAt:null}),entry('nA','e1',['p2'],{status:'Waiting',division:'A',confirmedAt:null})]});
  withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);
  assert.equal(s.entries.find(e=>e.id==='nC').status,'Waiting');assert.equal(s.entries.find(e=>e.id==='nA').status,'Confirmed');});
test('settle offers vacancies smallest capacity then ascending code',()=>{const s=state({events:[event('eBig','B01',{capacity:5}),event('eSmallB','A02',{capacity:1}),event('eSmallA','A01',{capacity:1}),event('eX1','X01'),event('eX2','X02')],entries:[
  entry('wBig','eBig',['p1'],{status:'Waiting',confirmedAt:null}),entry('wB','eSmallB',['p1'],{status:'Waiting',confirmedAt:null}),
  entry('wA','eSmallA',['p1'],{status:'Waiting',confirmedAt:null}),
  entry('x1','eBig',['p1']),entry('x2','eSmallA',['p1']),entry('x3','eSmallB',['p1']),
  entry('x4','eBig',['p2']),entry('x5','eX1',['p1']),entry('x6','eX2',['p1'])] });
  // p1 already has 3 confirmed; only one more allowance slot. Smallest
  // capacity (1) then code A01 must win it.
  s.entries.find(e=>e.id==='x2').status='Withdrawn';s.entries.find(e=>e.id==='x3').status='Withdrawn';
  s.entries=s.entries.filter(e=>e.id!=='x4');
  settleAllOpenEvents(s,EARLY);
  assert.equal(s.entries.find(e=>e.id==='wA').status,'Confirmed');
  assert.equal(s.entries.find(e=>e.id==='wB').status,'Waiting');assert.equal(s.entries.find(e=>e.id==='wBig').status,'Waiting');});
test('schedule move unblocks waiting promotion',()=>{const s=state({events:[event('e1','A01',{capacity:1}),event('e2','A02')],entries:[
  entry('n0','e1',['p10']),entry('nX','e2',['p1']),entry('nC','e1',['p1'],{status:'Waiting',division:'C',confirmedAt:null})]});
  const v=venue(s);const v2=venue(s,'LAB-B');schedule(s,'e2',v2.id,1,'09:30','10:30');schedule(s,'e1',v.id,1,'09:00','10:00');
  assert.equal(s.entries.find(e=>e.id==='nC').status,'Waiting');
  schedule(s,'e2',v2.id,1,'11:00','12:00',1);withdrawEntry(s,s.users.find(u=>u.id==='p10'),'n0','test',EARLY);
  assert.equal(s.entries.find(e=>e.id==='nC').status,'Confirmed');assert.ok(s.invoices.some(i=>i.entryId==='nC'));});
test('one member conflict prevents confirmation but entry joins queue',()=>{const s=state({events:[event('e1','A01',{capacity:5}),event('e2','A02')],entries:[entry('nX','e2',['p1'])]});
  const v=venue(s);const v2=venue(s,'LAB-B');schedule(s,'e1',v.id,1,'09:00','10:00');schedule(s,'e2',v2.id,1,'09:30','10:30');
  const out=submitWorkshop(s,s.users.find(u=>u.id==='p1'),'e1',EARLY);
  const created=s.entries.find(e=>e.eventId==='e1');assert.equal(created.status,'Waiting');});
test('workshop registration confirms and creates invoice immediately',()=>{const s=state({events:[event('e1','A01')]});
  submitWorkshop(s,s.users.find(u=>u.id==='p1'),'e1',EARLY);
  assert.equal(s.entries[0].status,'Confirmed');assert.equal(s.invoices.length,1);assert.equal(s.invoices[0].payerId,'p1');});
test('admin dashboard summarises venues sessions invoices',()=>{const s=state({events:[event('e1','A01')],entries:[entry('n1','e1',['p1'])]});const v=venue(s);schedule(s,'e1',v.id);
  const d=T.adminDashboard(s,admin(s),festival,EARLY);assert.equal(d.venues.length,1);assert.equal(d.sessions.length,1);assert.equal(d.invoices.outstanding,800);});
test('organiser dashboard only owned events for organiser',()=>{const s=state({events:[event('e1','A01'),event('e2','A02',{organizerId:'org2'})]});
  assert.deepEqual(T.organizerDashboard(s,org(s),festival,EARLY).events.map(e=>e.code),['A01']);});



