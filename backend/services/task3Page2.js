// CSC336 Task 3 Page 2: payment verification, attendance, refunds,
// judge qualification/evaluations, cancellation and idempotent operations.
// Local working-tree implementation; all mutations run inside the existing
// distributed lock in task3Routes.js, so simultaneous decisions serialize.
import {ensureTask3,ensureInvoice,invoiceView,settleWaiting} from './task3.js';

const iso=v=>v?new Date(v).toISOString():null;
const uid=p=>p+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
function fail(status,message,details={}){const e=new Error(message);e.status=status;Object.assign(e,details);throw e;}
const rosterOf=e=>[...new Set(e?.originalRosterIds||e?.rosterIds||e?.memberIds||(e?.members||[]).map(m=>m.id||m.userId||m).filter(Boolean))];
const normRef=v=>String(v||'').trim().toUpperCase();
const isAdmin=u=>u?.role==='admin';
const isOrganizer=u=>u?.role==='organizer'||u?.role==='admin';

export function ensurePage2(S){for(const e of S.events||[]){if(e.format)e.format=String(e.format).toLowerCase();if(e.state)e.state=String(e.state).toLowerCase()}for(const e of S.entries||[]){if(e.format)e.format=String(e.format).toLowerCase()}
  ensureTask3(S);
  for(const k of ['paymentSubmissions','attendanceRecords','evaluations','refundInstallments','operations','financialHistory','cancellations'])if(!Array.isArray(S[k]))S[k]=[];
  if(!Array.isArray(S.invitations))S.invitations=[];
  for(const inv of S.invoices){
    if(!inv.verifiedPaid)inv.verifiedPaid=inv.status==='settled'?Math.max(0,(inv.paidAmount||inv.amountDue||0)-(inv.outstanding||0)):0;if(inv.status==='settled'&&!inv.paidAmount)inv.paidAmount=inv.verifiedPaid;const vs=(S.paymentSubmissions||[]).filter(x=>x.invoiceId===inv.id&&x.status==='verified');if(vs.length){inv.verifiedPaid=vs.reduce((a,x)=>a+(x.amount||0),0);inv.paidAmount=inv.verifiedPaid;inv.outstanding=Math.max(0,(inv.amountDue||0)-inv.verifiedPaid-(inv.voidedAmount||0));if(inv.outstanding===0&&(inv.amountDue||0)>0){inv.status='settled';inv.paymentStatus='settled';}}
    inv.refundEntitlement=inv.refundEntitlement||0;
    inv.refundedAmount=inv.refundedAmount||0;
    inv.voidedAmount=inv.voidedAmount||0;
    if(!inv.paymentStatus)inv.paymentStatus=inv.status==='settled'?'verified':'unpaid';
  }
  return S;
}
function notify(S,userId,type,title,body,now,meta={}){
  if(!userId)return;
  const baseDedupeKey=meta.dedupeKey||null;const dedupeKey=baseDedupeKey?`${baseDedupeKey}:${userId}`:null;
  if(dedupeKey&&S.notifications.some(n=>n.recipientId===userId&&(n.dedupeKey===dedupeKey||n.dedupeKey===baseDedupeKey)))return;
  S.notifications.push({id:uid('ntf'),recipientId:userId,type,title,body,read:false,createdAt:iso(now),...meta,dedupeKey});
}
function history(S,type,now,data={}){S.financialHistory.push({id:uid('fin'),type,createdAt:iso(now),...data});}
function eventOf(S,id){return S.events.find(e=>e.id===id)||null;}
function entryOf(S,id){return S.entries.find(e=>e.id===id)||null;}
function invoiceOf(S,id){return S.invoices.find(i=>i.id===id)||null;}
function sessionOf(S,eventId){return S.sessions.find(s=>s.eventId===eventId)||null;}
function requireAdmin(actor){if(!isAdmin(actor))fail(403,'Admin access required');}
function stable(v){if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));return v;}
// Idempotency: identical retry returns the recorded outcome with no repeated
// financial/allocation/notification effects; reusing a transaction ID for a
// different operation is rejected.
export function runOperation(S,actor,type,input,now,fn){
  ensurePage2(S);
  const tx=normRef(input?.transactionId||input?.idempotencyKey||'');
  if(!tx)return fn();
  const {transactionId,idempotencyKey,...rest}=input||{};
  const fingerprint=JSON.stringify(stable({type,actorId:actor?.id,...rest}));
  const existing=S.operations.find(o=>o.transactionIdNormalized===tx);
  if(existing){
    if(existing.fingerprint!==fingerprint)fail(409,'Transaction ID was already used for a different operation');
    return structuredClone(existing.result);
  }
  const result=fn();
  S.operations.push({id:uid('op'),transactionId:tx,transactionIdNormalized:tx,type,fingerprint,result:structuredClone(result),actorId:actor?.id||null,createdAt:iso(now)});
  return result;
}
export function refundUnpaid(inv){return Math.max(0,(inv?.refundEntitlement||0)-(inv?.refundedAmount||0));}
export function fullySettled(S,entry){
  const inv=S.invoices.find(i=>i.entryId===entry?.id);
  if(!inv)return false;
  return inv.outstanding<=0&&(inv.amountDue===0||inv.verifiedPaid>=(inv.amountDue-(inv.voidedAmount||0)));
}
// ---- Payment submissions (admin verification) ------------------------------
export function paymentView(S,sub){
  const ev=eventOf(S,sub.eventId);const inv=invoiceOf(S,sub.invoiceId);
  return {...sub,eventCode:ev?.code||sub.eventCode||null,eventTitle:ev?.title||null,eventCancelled:ev?.state==='cancelled',
    verifiedBeforeCancellation:sub.status==='verified'&&(!ev?.cancelledAt||new Date(sub.verifiedAt)<=new Date(ev.cancelledAt)),
    awaitingDecision:sub.status==='pending',invoiceNumber:inv?.number||null};
}
export function listPayments(S,actor){
  ensurePage2(S);requireAdmin(actor);
  return S.paymentSubmissions.map(s=>paymentView(S,s)).sort((a,b)=>String(b.submittedAt).localeCompare(String(a.submittedAt)));
}
export function verifyPayment(S,actor,submissionId,input={},now=new Date()){
  ensurePage2(S);requireAdmin(actor);
  return runOperation(S,actor,'verify-payment',{submissionId,...input},now,()=>{
    const sub=S.paymentSubmissions.find(s=>s.id===submissionId);if(!sub)fail(404,'Payment submission not found');
    if(sub.status==='verified')return paymentView(S,sub);
    if(sub.status!=='pending')fail(409,'Only a pending payment can be verified');
    const inv=invoiceOf(S,sub.invoiceId);if(!inv)fail(404,'Invoice not found');
    if(inv.outstanding<=0)fail(409,'Invoice has no outstanding balance');
    if(sub.amount>inv.outstanding)fail(409,'Payment exceeds outstanding balance');
    sub.status='verified';sub.verifiedBy=actor.id;sub.verifiedAt=iso(now);
    inv.verifiedPaid=(inv.verifiedPaid||0)+sub.amount;inv.paidAmount=inv.verifiedPaid;
    inv.outstanding=Math.max(0,inv.amountDue-inv.verifiedPaid-(inv.voidedAmount||0));
    inv.paymentStatus=inv.outstanding===0?'verified':'partially_verified';
    if(inv.outstanding===0){inv.status='settled';inv.settledAt=iso(now);}
    history(S,'payment_verified',now,{submissionId:sub.id,invoiceId:inv.id,entryId:sub.entryId,amount:sub.amount,reference:sub.reference});
    for(const uid2 of new Set([sub.payerId,...(inv.rosterIds||[])]))notify(S,uid2,'payment_verified','Payment verified',`Payment ${sub.reference} for invoice ${inv.number} was verified.`,now,{eventId:sub.eventId,invoiceId:inv.id,dedupeKey:'pay-verified-'+sub.id});
    return paymentView(S,sub);
  });
}
export function rejectPayment(S,actor,submissionId,input={},now=new Date()){
  ensurePage2(S);requireAdmin(actor);
  const reason=String(input.reason||'').trim();if(!reason)fail(400,'Rejection reason is required');
  return runOperation(S,actor,'reject-payment',{submissionId,...input},now,()=>{
    const sub=S.paymentSubmissions.find(s=>s.id===submissionId);if(!sub)fail(404,'Payment submission not found');
    if(sub.status==='rejected')return paymentView(S,sub);
    if(sub.status!=='pending')fail(409,'Only a pending payment can be rejected');
    const inv=invoiceOf(S,sub.invoiceId);
    sub.status='rejected';sub.rejectionReason=reason;sub.rejectedBy=actor.id;sub.rejectedAt=iso(now);
    if(inv&&inv.outstanding>0)inv.paymentStatus='rejected';
    history(S,'payment_rejected',now,{submissionId:sub.id,invoiceId:sub.invoiceId,entryId:sub.entryId,amount:sub.amount,reference:sub.reference,reason});
    notify(S,sub.payerId,'payment_rejected','Payment rejected',`Payment ${sub.reference} was rejected: ${reason}. Submit a replacement with a fresh reference.`,now,{eventId:sub.eventId,invoiceId:sub.invoiceId,dedupeKey:'pay-rejected-'+sub.id});
    return paymentView(S,sub);
  });
}
// ---- Withdrawal refunds -----------------------------------------------------
// Voluntary withdrawal: 90% of verified payment, nearest rupee halves up.
// Organizer withdrawal: payer receives the full verified amount as entitlement.
// Outstanding balance and any pending submission are voided.
export function applyWithdrawalFinancials(S,entry,actor,now=new Date(),kind='voluntary'){
  ensurePage2(S);
  const inv=S.invoices.find(i=>i.entryId===entry.id);if(!inv)return null;
  if(inv.withdrawalFinancialsApplied)return invoiceView(S,inv,actor);
  const verified=inv.verifiedPaid||0;
  inv.refundEntitlement=kind==='organizer'?verified:Math.floor((verified*90+50)/100);
  inv.voidedAmount=(inv.voidedAmount||0)+(inv.outstanding||0);inv.outstanding=0;
  inv.status=refundUnpaid(inv)>0?'refund_pending':'void';inv.paymentStatus=inv.status;
  inv.withdrawalFinancialsApplied=true;inv.withdrawalKind=kind;
  for(const sub of S.paymentSubmissions.filter(s=>s.entryId===entry.id&&s.status==='pending')){sub.status='voided';sub.voidReason='Entry withdrawn';sub.voidedAt=iso(now);}
  history(S,'withdrawal_refund_entitlement',now,{invoiceId:inv.id,entryId:entry.id,kind,verifiedPaid:verified,refundEntitlement:inv.refundEntitlement});
  notify(S,inv.payerId,'refund_entitlement','Refund entitlement recorded',`Invoice ${inv.number}: refund entitlement Rs ${inv.refundEntitlement} (${kind} withdrawal). Outstanding balance voided.`,now,{eventId:inv.eventId,invoiceId:inv.id,dedupeKey:'withdraw-refund-'+inv.id});
  return invoiceView(S,inv,actor);
}
// ---- Attendance --------------------------------------------------------------
function attendanceOf(S,eventId){return S.attendanceRecords.find(a=>a.eventId===eventId)||null;}
export function qualificationFor(S,record,entry){
  const ev=eventOf(S,record.eventId);
  const roster=[...new Set(record.roster.find(r=>r.entryId===entry.id)?.memberIds||rosterOf(entry))];
  const captainId=entry.originalCaptainId||entry.captainId||roster[0]||null;
  const marks=record.marks?.[entry.id]||{};
  const present=roster.filter(id=>marks[id]===true);
  const required=Math.ceil(roster.length*0.75);
  const captainPresent=!!captainId&&marks[captainId]===true;
  const qualified=ev?.format==='competition'&&record.status==='final'&&captainPresent&&present.length>=required;
  let reason=null;
  if(ev?.format!=='competition')reason='Workshop attendance has no competitive qualification';
  else if(record.status!=='final')reason='Attendance is not final yet';
  else if(!captainPresent)reason='Captain absent';
  else if(present.length<required)reason=`Only ${present.length} of required ${required} submitted roster members present (75% rounded up)`;
  return {entryId:entry.id,teamName:entry.teamName||null,captainId,rosterSize:roster.length,presentCount:present.length,requiredHeadcount:required,captainPresent,qualified,excludedReason:qualified?null:reason,rank:null};
}
export function attendanceView(S,record){
  if(!record)return null;
  const ev=eventOf(S,record.eventId);
  return {...record,eventCode:ev?.code||null,eventTitle:ev?.title||null,format:ev?.format||null,image:ev?.image||ev?.imageUrl||null,
    entries:record.roster.map(r=>{const e=entryOf(S,r.entryId)||{id:r.entryId};return {...r,teamName:e.teamName||null,marks:record.marks?.[r.entryId]||{},fullySettled:fullySettled(S,e),qualification:qualificationFor(S,record,e)};})};
}
function requireEventOrganizer(S,actor,eventId){
  const ev=eventOf(S,eventId);if(!ev)fail(404,'Event not found');
  if(!isAdmin(actor)&&ev.organizerId!==actor?.id&&ev.ownerId!==actor?.id)fail(403,'Only the event organizer can do this');
  return ev;
}
export function getAttendance(S,actor,eventId){
  ensurePage2(S);const ev=requireEventOrganizer(S,actor,eventId);
  return attendanceView(S,attendanceOf(S,eventId))||{eventId,eventCode:ev.code,eventTitle:ev.title,format:ev.format,status:'not_open',roster:[],entries:[],session:sessionOf(S,eventId)};
}
export function openAttendance(S,actor,eventId,now=new Date()){
  ensurePage2(S);const ev=requireEventOrganizer(S,actor,eventId);
  const existing=attendanceOf(S,eventId);if(existing)return attendanceView(S,existing);
  if(ev.state==='cancelled')fail(409,'Cancelled event attendance cannot open');
  if(ev.state!=='published')fail(409,'Only a published event can open attendance');
  const session=sessionOf(S,eventId);if(!session)fail(409,'Event is not scheduled');
  if(ev.registrationClosesAt&&new Date(now)<new Date(ev.registrationClosesAt))fail(409,'Attendance opens after registration closes (festival clock)');
  if(ev.format==='competition'){
    const judges=S.judgeAssignments.filter(j=>j.eventId===eventId);
    if(judges.length!==3)fail(409,'Scheduled competition requires exactly 3 distinct judges before attendance opens');
  }
  const roster=S.entries.filter(e=>e.eventId===eventId&&e.status==='Confirmed').map(e=>({entryId:e.id,memberIds:rosterOf(e),captainId:e.originalCaptainId||e.captainId||null}));
  const record={id:uid('att'),eventId,venueId:session.venueId,venueCode:session.venueCode||null,session:{...session},roster,marks:{},status:'open',openedBy:actor.id,openedAt:iso(now),finalizedBy:null,finalizedAt:null,version:1};
  for(const r of roster){record.marks[r.entryId]={};for(const m of r.memberIds)record.marks[r.entryId][m]=null;}
  S.attendanceRecords.push(record);
  history(S,'attendance_opened',now,{eventId,attendanceId:record.id,entries:roster.length});
  return attendanceView(S,record);
}
function normalizeMarks(input){
  const out={};
  if(Array.isArray(input?.marks)){for(const m of input.marks){out[m.entryId]=out[m.entryId]||{};out[m.entryId][m.memberId]=m.present===true;}}
  else if(input?.marks&&typeof input.marks==='object'){for(const [entryId,members] of Object.entries(input.marks)){out[entryId]={};for(const [memberId,v] of Object.entries(members||{}))out[entryId][memberId]=(v===true||v==='present');}}
  return out;
}
export function saveAttendance(S,actor,eventId,input={},now=new Date()){
  ensurePage2(S);requireEventOrganizer(S,actor,eventId);
  const record=attendanceOf(S,eventId);if(!record)fail(409,'Attendance is not open');
  if(record.status==='final')fail(409,'Final attendance cannot be revised');
  const marks=normalizeMarks(input);
  for(const [entryId,members] of Object.entries(marks)){
    const frozen=record.roster.find(r=>r.entryId===entryId);if(!frozen)fail(400,'Entry is not in the frozen attendance roster');
    const entry=entryOf(S,entryId);
    for(const [memberId,present] of Object.entries(members)){
      if(!frozen.memberIds.includes(memberId))fail(400,'Member is not in the frozen attendance roster');
      if(present&&!fullySettled(S,entry))fail(409,'Only members of fully settled entries can be marked present');
      record.marks[entryId][memberId]=present;
    }
  }
  record.version=(record.version||1)+1;record.updatedBy=actor.id;record.updatedAt=iso(now);
  return attendanceView(S,record);
}
export function finalAttendance(S,actor,eventId,input={},now=new Date()){
  ensurePage2(S);requireEventOrganizer(S,actor,eventId);
  return runOperation(S,actor,'final-attendance',{eventId,...input},now,()=>{
    const record=attendanceOf(S,eventId);if(!record)fail(409,'Attendance is not open');
    if(record.status==='final')return attendanceView(S,record);
    if(input?.marks)saveAttendance(S,actor,eventId,input,now);
    for(const r of record.roster){
      const entry=entryOf(S,r.entryId);
      for(const m of r.memberIds){
        const v=record.marks?.[r.entryId]?.[m];
        if(v!==true&&v!==false)fail(409,'Every confirmed member must be marked present or absent before final attendance');
        if(v===true&&!fullySettled(S,entry))fail(409,'Only members of fully settled entries can be present');
      }
    }
    record.status='final';record.finalizedBy=actor.id;record.finalizedAt=iso(now);record.version=(record.version||1)+1;
    history(S,'attendance_final',now,{eventId,attendanceId:record.id});
    for(const r of record.roster){const e=entryOf(S,r.entryId);for(const uid2 of new Set(rosterOf(e||{})))notify(S,uid2,'attendance_final','Attendance finalized',`Attendance for ${eventOf(S,eventId)?.code||eventId} is final.`,now,{eventId,dedupeKey:'attendance-final-'+record.id});}
    return attendanceView(S,record);
  });
}
// ---- Judges: exactly 3, lock after first submitted evaluation ---------------
export function setJudges(S,actor,eventId,judgeIds,now=new Date()){
  ensurePage2(S);const ev=requireEventOrganizer(S,actor,eventId);
  if(ev.state!=='published')fail(409,'Cancelled events cannot reopen or take judge assignments.');if(ev.format!=='competition')fail(400,'Only competitions require judges');
  const ids=[...new Set((judgeIds||[]).filter(Boolean))];
  if(ids.length!==3)fail(400,'Exactly 3 distinct judges are required');
  if(S.evaluations.some(e=>e.eventId===eventId&&e.status==='submitted'))fail(409,'Judge assignments are fixed after the first evaluation is submitted');
  for(const id of ids){const u=S.users.find(x=>x.id===id);if(!u||u.role!=='judge')fail(400,'Selected judge is not a judge user');}
  const session=sessionOf(S,eventId);
  if(session){for(const id of ids){for(const a of S.judgeAssignments.filter(j=>j.judgeId===id&&j.eventId!==eventId)){const other=sessionOf(S,a.eventId);if(other&&other.day===session.day&&other.startMinutes<session.endMinutes&&session.startMinutes<other.endMinutes)fail(409,'Judge has an overlapping assigned competition');}}}
  const before=S.judgeAssignments.filter(j=>j.eventId===eventId).map(j=>j.judgeId).sort().join(',');
  S.judgeAssignments=S.judgeAssignments.filter(j=>j.eventId!==eventId);
  for(const id of ids)S.judgeAssignments.push({id:uid('ja'),eventId,judgeId:id,assignedBy:actor.id,assignedAt:iso(now)});
  if(before!==[...ids].sort().join(','))for(const id of ids)notify(S,id,'judge_assigned','Judge assignment',`You are assigned to judge ${ev.code} ${ev.title}.`,now,{eventId,dedupeKey:'judge-set-'+eventId+'-'+id+'-'+[...ids].sort().join('-')});
  return {eventId,judgeIds:ids};
}
export function judgeCompetitions(S,actor){
  ensurePage2(S);if(actor?.role!=='judge'&&!isAdmin(actor))fail(403,'Judge access required');
  const assignments=isAdmin(actor)?S.judgeAssignments:S.judgeAssignments.filter(j=>j.judgeId===actor.id);
  const eventIds=[...new Set(assignments.map(a=>a.eventId))];
  return eventIds.map(eventId=>{
    const ev=eventOf(S,eventId);const record=attendanceOf(S,eventId);const session=sessionOf(S,eventId);
    const teams=(record?record.roster:S.entries.filter(e=>e.eventId===eventId&&e.status==='Confirmed').map(e=>({entryId:e.id}))).map(r=>{
      const e=entryOf(S,r.entryId);const q=record?qualificationFor(S,record,e):null;
      const mine=S.evaluations.find(x=>x.eventId===eventId&&x.entryId===r.entryId&&x.judgeId===actor.id);
      return {entryId:r.entryId,teamName:e?.teamName||null,qualified:q?.qualified||false,excludedReason:q?.excludedReason||'Attendance is not final yet',presentCount:q?.presentCount??null,requiredHeadcount:q?.requiredHeadcount??null,myEvaluation:mine?{status:mine.status,score:mine.score??null,updatedAt:mine.updatedAt,submittedAt:mine.submittedAt||null}:null};
    });
    const eligible=teams.filter(t=>t.qualified);
    return {eventId,code:ev?.code,title:ev?.title,format:ev?.format,image:ev?.image||ev?.imageUrl||null,state:ev?.state,session,attendanceStatus:record?.status||'not_open',teams,eligibleTeams:eligible,progress:{eligible:eligible.length,submitted:eligible.filter(t=>t.myEvaluation?.status==='submitted').length,drafts:eligible.filter(t=>t.myEvaluation?.status==='draft').length}};
  }).filter(x=>x.format==='competition');
}
function requireEvaluationContext(S,actor,eventId,entryId){
  ensurePage2(S);const ev=eventOf(S,eventId);if(!ev)fail(404,'Event not found');
  if(ev.format!=='competition')fail(400,'Workshop attendance has no competitive scores');
  if(actor?.role!=='judge')fail(403,'Judge access required');
  if(!S.judgeAssignments.some(j=>j.eventId===eventId&&j.judgeId===actor.id))fail(403,'Judge is not assigned to this competition');
  const record=attendanceOf(S,eventId);if(!record||record.status!=='final')fail(409,'Scores require final attendance');
  const entry=entryOf(S,entryId);if(!entry||entry.eventId!==eventId)fail(404,'Team entry not found');
  const q=qualificationFor(S,record,entry);if(!q.qualified)fail(409,q.excludedReason||'Team is not eligible');
  return {ev,record,entry,q};
}
export function saveEvaluationDraft(S,actor,eventId,entryId,input={},now=new Date()){if((S.resultVersions||[]).some(v=>v.eventId===eventId))fail(409,'Results are published; ordinary evaluation edits are locked.');
  requireEvaluationContext(S,actor,eventId,entryId);
  let ev=S.evaluations.find(e=>e.eventId===eventId&&e.entryId===entryId&&e.judgeId===actor.id);
  if(ev?.status==='submitted')fail(409,'Submitted evaluation cannot be revised as a draft');
  if(!ev){ev={id:uid('eval'),eventId,entryId,judgeId:actor.id,status:'draft',createdAt:iso(now)};S.evaluations.push(ev);}
  ev.score=input.score===undefined?ev.score??null:Number(input.score);
  ev.comments=String(input.comments??ev.comments??'');ev.criteria=input.criteria||ev.criteria||{};ev.updatedAt=iso(now);
  return {...ev};
}
export function submitEvaluation(S,actor,eventId,entryId,input={},now=new Date()){if((S.resultVersions||[]).some(v=>v.eventId===eventId))fail(409,'Results are published; ordinary evaluation edits are locked.');
  ensurePage2(S);
  return runOperation(S,actor,'submit-evaluation',{eventId,entryId,...input},now,()=>{
    requireEvaluationContext(S,actor,eventId,entryId);
    let ev=S.evaluations.find(e=>e.eventId===eventId&&e.entryId===entryId&&e.judgeId===actor.id);
    if(ev?.status==='submitted')return {...ev};
    const score=Number(input.score??ev?.score);
    if(!Number.isFinite(score)||score<0||score>100)fail(400,'A score between 0 and 100 is required to submit');
    if(!ev){ev={id:uid('eval'),eventId,entryId,judgeId:actor.id,createdAt:iso(now)};S.evaluations.push(ev);}
    ev.status='submitted';ev.score=score;ev.comments=String(input.comments??ev.comments??'');ev.criteria=input.criteria||ev.criteria||{};ev.submittedAt=iso(now);ev.updatedAt=iso(now);
    history(S,'evaluation_submitted',now,{eventId,entryId,judgeId:actor.id,evaluationId:ev.id});
    return {...ev};
  });
}
// ---- Cancellation and refund installments -----------------------------------
export function cancelEvent(S,actor,eventId,input={},now=new Date()){
  ensurePage2(S);requireAdmin(actor);
  return runOperation(S,actor,'cancel-event',{eventId,...input},now,()=>{
    const ev=eventOf(S,eventId);if(!ev)fail(404,'Event not found');
    if(ev.state==='cancelled')return {eventId,code:ev.code,state:'cancelled',cancellation:ev.cancellation,alreadyCancelled:true};
    if(ev.state!=='published')fail(409,'Only a published event can be cancelled');
    if(attendanceOf(S,eventId))fail(409,'Event cannot be cancelled after attendance opens');
    const reason=String(input.reason||'Cancelled by admin').trim();
    const session=sessionOf(S,eventId);
    const releasedJudgeIds=S.judgeAssignments.filter(j=>j.eventId===eventId).map(j=>j.judgeId);
    const affected=S.entries.filter(e=>e.eventId===eventId);
    const cancellation={id:uid('cancel'),eventId,code:ev.code,title:ev.title,reason,cancelledBy:actor.id,cancelledAt:iso(now),releasedVenueId:session?.venueId||null,releasedSession:session?{...session}:null,releasedJudgeIds,affectedEntryIds:affected.map(e=>e.id)};
    ev.state='cancelled';ev.cancelledAt=iso(now);ev.cancellation=cancellation;
    S.cancellations.push(cancellation);
    S.sessions=S.sessions.filter(s=>s.eventId!==eventId);
    S.judgeAssignments=S.judgeAssignments.filter(j=>j.eventId!==eventId);
    for(const inv of S.invitations){if(inv.eventId===eventId&&inv.status==='pending'){inv.status='ended';inv.endedAt=iso(now);inv.endReason='Event cancelled';}}
    for(const entry of affected){
      const wasActive=entry.status==='Confirmed'||entry.status==='Waiting';
      const inv=S.invoices.find(i=>i.entryId===entry.id);
      let refundEntitlement=inv?.refundEntitlement||0,refundUnpaidAmount=inv?refundUnpaid(inv):0;
      if(inv){
        const verified=inv.verifiedPaid||0;
        inv.refundEntitlement=verified;
        inv.voidedAmount=(inv.voidedAmount||0)+(inv.outstanding||0);inv.outstanding=0;
        inv.status=refundUnpaid(inv)>0?'refund_pending':'void';inv.paymentStatus=inv.status;inv.cancellationId=cancellation.id;
        refundEntitlement=inv.refundEntitlement;refundUnpaidAmount=refundUnpaid(inv);
      }
      for(const sub of S.paymentSubmissions.filter(s=>s.entryId===entry.id&&s.status==='pending')){sub.status='voided';sub.voidReason='Event cancelled';sub.voidedAt=iso(now);}
      if(wasActive){entry.status='Withdrawn';entry.withdrawnAt=iso(now);entry.withdrawalReason='Event cancelled';entry.cancelledEvent=true;}
      const recipients=new Set([...rosterOf(entry),entry.captainId,entry.participantId,inv?.payerId].filter(Boolean));
      for(const uid2 of recipients)notify(S,uid2,'event_cancelled','Event cancelled',`${ev.code} ${ev.title} was cancelled. Refund entitlement Rs ${refundEntitlement}; unpaid refund Rs ${refundUnpaidAmount}; unpaid balances and pending payments voided.`,now,{eventId,invoiceId:inv?.id||null,dedupeKey:'cancel-'+cancellation.id+'-'+entry.id});
    }
    for(const judgeId of releasedJudgeIds)notify(S,judgeId,'judge_released','Judge assignment released',`${ev.code} was cancelled and your judge assignment was released.`,now,{eventId,dedupeKey:'cancel-judge-'+cancellation.id+'-'+judgeId});
    history(S,'event_cancelled',now,{eventId,cancellationId:cancellation.id,affectedEntries:affected.length});
    settleWaiting(S,now);
    return {eventId,code:ev.code,state:'cancelled',cancellation};
  });
}
export function settleRefund(S,actor,invoiceId,input={},now=new Date()){
  ensurePage2(S);requireAdmin(actor);
  const tx=normRef(input.transactionId||'');if(!tx)fail(400,'Distinct refund transaction ID is required');
  return runOperation(S,actor,'settle-refund',{invoiceId,...input},now,()=>{
    const inv=invoiceOf(S,invoiceId);if(!inv)fail(404,'Invoice not found');
    const amount=Number(input.amount);
    if(!Number.isInteger(amount)||amount<=0)fail(400,'Refund installment must be a positive whole rupee amount');
    if(amount>refundUnpaid(inv))fail(409,'Refund installment exceeds unpaid entitlement');
    const installment={id:uid('refund'),invoiceId,entryId:inv.entryId,eventId:inv.eventId,amount,transactionId:tx,transactionIdNormalized:tx,settledBy:actor.id,settledAt:iso(now)};
    S.refundInstallments.push(installment);
    inv.refundedAmount=(inv.refundedAmount||0)+amount;
    inv.status=refundUnpaid(inv)===0?'refunded':'refund_pending';inv.paymentStatus=inv.status;
    history(S,'refund_installment',now,{invoiceId,entryId:inv.entryId,amount,transactionId:tx,unpaidAfter:refundUnpaid(inv)});
    notify(S,inv.payerId,'refund_settled','Refund installment settled',`Rs ${amount} refunded for invoice ${inv.number}. Remaining unpaid refund Rs ${refundUnpaid(inv)}.`,now,{eventId:inv.eventId,invoiceId,dedupeKey:'refund-'+tx});
    return {...installment,refundEntitlement:inv.refundEntitlement,refundedAmount:inv.refundedAmount,unpaidRefund:refundUnpaid(inv)};
  });
}
export function adminPage2Dashboard(S,actor){
  ensurePage2(S);requireAdmin(actor);
  const payments=listPayments(S,actor);
  return {payments,pendingPayments:payments.filter(p=>p.status==='pending'),
    verifiedBeforeCancellation:payments.filter(p=>p.verifiedBeforeCancellation),
    awaitingDecision:payments.filter(p=>p.awaitingDecision),
    refunds:S.invoices.filter(i=>(i.refundEntitlement||0)>0||refundUnpaid(i)>0).map(i=>({...invoiceView(S,i,actor),unpaidRefund:refundUnpaid(i),installments:S.refundInstallments.filter(r=>r.invoiceId===i.id)})),
    refundInstallments:S.refundInstallments,cancellations:S.cancellations,
    events:S.events.filter(e=>e.state==='published'||e.state==='cancelled').map(e=>({id:e.id,code:e.code,title:e.title,format:e.format,state:e.state,image:e.image||e.imageUrl||null,attendanceStatus:attendanceOf(S,e.id)?.status||'not_open',cancellation:e.cancellation||null})),
    history:[...S.financialHistory].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))};
}
export function participantStatement(S,actor){
  ensurePage2(S);
  const invoices=S.invoices.filter(i=>i.payerId===actor.id||(i.rosterIds||[]).includes(actor.id));
  const ids=new Set(invoices.map(i=>i.id));
  return {invoices:invoices.map(i=>({...invoiceView(S,i,actor),unpaidRefund:refundUnpaid(i),installments:S.refundInstallments.filter(r=>r.invoiceId===i.id),submissions:S.paymentSubmissions.filter(s=>s.invoiceId===i.id)})),
    history:S.financialHistory.filter(h=>ids.has(h.invoiceId)),
    notifications:S.notifications.filter(n=>n.recipientId===actor.id).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))};
}
