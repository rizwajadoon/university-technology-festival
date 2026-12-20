import {ensureInvoice,entryScheduleConflict,rosterScheduleConflict} from './task3.js';
import {applyWithdrawalFinancials} from './task3Page2.js';
import crypto from 'node:crypto';
export const MAX_CONFIRMED=4,MAX_TEAM=4,MIN_TEAM=2;
const rank={C:0,A:1,B:2};
export function fail(status,message,extra={}){throw Object.assign(new Error(message),{status,...extra})}
const iso=d=>new Date(d).toISOString();
const ms=d=>new Date(d).getTime();
const uid=p=>p+'-'+crypto.randomUUID().slice(0,8);
export const userById=(S,id)=>S.users.find(u=>u.id===id);
export const eventById=(S,id)=>S.events.find(e=>e.id===id&&(e.state||e.status)==='published')||S.events.find(e=>e.id===id)||S.events.find(e=>e.code===id&&(e.state||e.status)==='published')||S.events.find(e=>e.code===id);
export const teamById=(S,id)=>S.teams.find(t=>t.id===id);
export const isOpen=(ev,now)=>!!ev&&(ev.state||ev.status)==='published'&&ms((ev.registrationOpensAt||ev.registrationOpens))<=ms(now)&&ms(now)<ms((ev.registrationClosesAt||ev.registrationCloses));
export function regState(ev,now){if(!ev||(ev.state||ev.status)!=='published')return 'Draft';if(ms(now)<ms((ev.registrationOpensAt||ev.registrationOpens)))return 'Upcoming';if(ms(now)<ms((ev.registrationClosesAt||ev.registrationCloses)))return 'Open';return 'Closed'}
export const confirmedEntries=(S,eventId)=>S.entries.filter(e=>e.eventId===eventId&&e.status==='Confirmed');
export const waitingEntries=(S,eventId)=>S.entries.filter(e=>e.eventId===eventId&&e.status==='Waiting').sort((a,b)=>(rank[a.division]-rank[b.division])||(ms(a.submittedAt)-ms(b.submittedAt))||(a.seq-b.seq));
export const occupancy=(S,eventId)=>confirmedEntries(S,eventId).length;
export const vacancies=(S,ev)=>Math.max(0,(ev.capacity||0)-occupancy(S,ev.id));
export const confirmedCountFor=(S,userId)=>S.entries.filter(e=>e.status==='Confirmed'&&e.rosterIds.includes(userId)).length;
export const remainingAllowance=(S,userId)=>Math.max(0,MAX_CONFIRMED-confirmedCountFor(S,userId));
export const blockingMembers=(S,entry)=>entry.rosterIds.filter(id=>remainingAllowance(S,id)<=0);
export const isEligible=(S,entry)=>blockingMembers(S,entry).length===0&&!entryScheduleConflict(S,entry); // Task 3: one member clash blocks confirmation
export const activeEntryForUser=(S,userId,eventId)=>S.entries.find(e=>e.eventId===eventId&&['Confirmed','Waiting'].includes(e.status)&&e.rosterIds.includes(userId));
export const teamForUserEvent=(S,userId,eventId)=>S.teams.find(t=>t.eventId===eventId&&t.memberIds.includes(userId));
function person(S,id){const u=userById(S,id);return u?{id:u.id,name:u.name,email:u.email,division:u.academicDivision,role:u.role}:{id,name:id,email:'',division:'',role:''}}
export function notify(S,recipientId,type,ev,message,now,extra={}){
 const key=[recipientId,type,ev?.id||'',extra.entryId||'',extra.teamId||'',extra.invitationId||''].join('|');
 if(S.notifications.some(n=>n.dedupeKey===key))return null;
 const n={id:uid('ntf'),recipientId,type,eventId:ev?.id||null,eventCode:ev?.code||null,teamId:extra.teamId||null,entryId:extra.entryId||null,invitationId:extra.invitationId||null,message,reason:extra.reason||null,read:false,readAt:null,dedupeKey:key,createdAt:iso(now)};
 S.notifications.push(n);return n;
}
function expireInvitation(S,inv,now,notifyRecipient=true){
 if(inv.status!=='pending')return false;
 inv.status='expired';inv.outcomeAt=iso(now);
 const ev=eventById(S,inv.eventId),team=teamById(S,inv.teamId);
 if(notifyRecipient)notify(S,inv.recipientId,'invitation_expired',ev,`Your invitation to team ${team?.name||''} for ${ev?.code||''} expired.`,now,{teamId:inv.teamId,invitationId:inv.id});
 return true;
}
function expirePendingForUserCompetition(S,userId,eventId,now,exceptTeamId=null){
 let n=0;for(const inv of S.invitations){if(inv.recipientId===userId&&inv.eventId===eventId&&inv.status==='pending'&&inv.teamId!==exceptTeamId){if(expireInvitation(S,inv,now))n++}}return n;
}
function expireTeamInvitations(S,team,now){let n=0;for(const inv of S.invitations){if(inv.teamId===team.id&&inv.status==='pending'){if(expireInvitation(S,inv,now))n++}}return n}
export function entryView(S,e,now){
 const ev=eventById(S,e.eventId);const queue=e.status==='Waiting'?waitingEntries(S,e.eventId):[];
 return {...e,eventTitle:ev?.title||'',queuePosition:e.status==='Waiting'?queue.findIndex(x=>x.id===e.id)+1:null,queueSize:waitingEntries(S,e.eventId).length,roster:e.rosterIds.map(id=>person(S,id)),originalRoster:e.originalRosterIds.map(id=>person(S,id)),captain:person(S,e.captainId),originalCaptain:person(S,e.originalCaptainId),blockingMembers:blockingMembers(S,e).map(id=>person(S,id)),eligible:isEligible(S,e)};
}
export function teamView(S,t){
 const ev=eventById(S,t.eventId);const entry=t.activeEntryId?S.entries.find(e=>e.id===t.activeEntryId):null;
 return {...t,eventTitle:ev?.title||'',format:String(ev?.format||'competition').toLowerCase(),captain:person(S,t.captainId),members:t.memberIds.map(id=>person(S,id)),pendingInvitations:S.invitations.filter(i=>i.teamId===t.id&&i.status==='pending').map(i=>invitationView(S,i)),registrationStatus:entry?entry.status:t.registrationStatus,activeEntry:entry?entryView(S,entry):null};
}
export function invitationView(S,i){
 const ev=eventById(S,i.eventId),team=teamById(S,i.teamId);
 return {...i,eventTitle:ev?.title||'',teamName:team?.name||'',sender:person(S,i.senderId),recipient:person(S,i.recipientId)};
}
export function eventStats(S,ev,now,actor=null){
 const occ=occupancy(S,ev.id),queue=waitingEntries(S,ev.id);
 return {id:ev.id,code:ev.code,title:ev.title,format:String(ev.format).toLowerCase(),category:ev.category,capacity:ev.capacity,occupancy:occ,vacancies:Math.max(0,ev.capacity-occ),queueSize:queue.length,registrationState:regState(ev,now),registrationOpens:(ev.registrationOpensAt||ev.registrationOpens),registrationCloses:(ev.registrationClosesAt||ev.registrationCloses),startsAt:ev.startsAt,endsAt:ev.endsAt,venue:ev.venue,organizerId:ev.organizerId,description:ev.description,myEntry:actor?(()=>{const e=activeEntryForUser(S,actor.id,ev.id);return e?entryView(S,e,now):null})():null,myTeam:actor?(()=>{const t=teamForUserEvent(S,actor.id,ev.id);return t?teamView(S,t):null})():null,remainingAllowance:actor&&actor.role==='participant'?remainingAllowance(S,actor.id):null};
}
function promote(S,entry,now){
 const firstConfirmation=!entry.confirmedAt;entry.status='Confirmed';entry.confirmedAt=iso(now);entry.updatedAt=iso(now);if(firstConfirmation||!entry.originalConfirmedAt)entry.originalConfirmedAt=entry.confirmedAt;ensureInvoice(S,entry,now); // Task 3 invoice on promotion
 const team=entry.teamId?teamById(S,entry.teamId):null;
 if(team){team.registrationStatus='Confirmed';team.updatedAt=iso(now)}
 const ev=eventById(S,entry.eventId);
 for(const id of entry.rosterIds)notify(S,id,'promotion',ev,`Your entry ${entry.id} for ${ev.code} was promoted from the waiting list and is now Confirmed.`,now,{entryId:entry.id,teamId:entry.teamId});
 return entry;
}
export function settleEvent(S,ev,now){
 const promoted=[];if(!isOpen(ev,now))return promoted;
 while(vacancies(S,ev)>0){
  const next=waitingEntries(S,ev.id).find(e=>isEligible(S,e));
  if(!next)break;
  promoted.push(promote(S,next,now));
 }
 return promoted;
}
export function settleAllOpenEvents(S,now){
 const evs=S.events.filter(ev=>isOpen(ev,now)).sort((a,b)=>(a.capacity-b.capacity)||String(a.code).localeCompare(String(b.code)));
 const promoted=[];
 for(const ev of evs)promoted.push(...settleEvent(S,ev,now));
 return promoted;
}
export function processClosings(S,now,from=null){
 const due=S.events.filter(ev=>(ev.state||ev.status)==='published'&&ms((ev.registrationClosesAt||ev.registrationCloses))<=ms(now)&&(from===null||ms((ev.registrationClosesAt||ev.registrationCloses))>ms(from)))
  .sort((a,b)=>(ms(a.registrationCloses)-ms(b.registrationCloses))||String(a.code).localeCompare(String(b.code)));
 let changed=0;const processed=[];
 for(const ev of due){
  let touched=false;
  for(const inv of S.invitations){if(inv.eventId===ev.id&&inv.status==='pending'){expireInvitation(S,inv,(ev.registrationClosesAt||ev.registrationCloses));touched=true;changed++}}
  for(const e of waitingEntries(S,ev.id)){
   e.status='Expired';e.expiredAt=iso((ev.registrationClosesAt||ev.registrationCloses));e.updatedAt=iso((ev.registrationClosesAt||ev.registrationCloses));touched=true;changed++;
   const team=e.teamId?teamById(S,e.teamId):null;
   if(team&&team.activeEntryId===e.id){team.locked=false;team.activeEntryId=null;team.registrationStatus='Not entered';team.updatedAt=iso((ev.registrationClosesAt||ev.registrationCloses))}
   for(const id of e.rosterIds)notify(S,id,'waiting_expired',ev,`Your waiting entry ${e.id} for ${ev.code} expired when registration closed.`,(ev.registrationClosesAt||ev.registrationCloses),{entryId:e.id,teamId:e.teamId});
  }
  if(touched)processed.push(ev.code);
 }
 return {changed,processed};
}
function requireParticipant(actor){if(!actor||actor.role!=='participant')fail(403,'Only participants can do this')}
function requireOpenEvent(S,eventId,format=null){
 const ev=eventById(S,eventId);if(!ev||(ev.state||ev.status)!=='published')fail(404,'Published event not found');
 if(format&&String(ev.format).toLowerCase()!==format)fail(400,`This event is a ${ev.format}, not a ${format}`);
 return ev;
}
function requireOpen(ev,now){if(!isOpen(ev,now))fail(409,`Registration is ${regState(ev,now)} for ${ev.code}; entries and membership changes are only allowed while registration is Open`)}
export function createTeam(S,actor,eventId,name,now){
 requireParticipant(actor);const ev=requireOpenEvent(S,eventId,'competition');requireOpen(ev,now);
 const clean=String(name||'').trim();if(clean.length<2||clean.length>60)fail(400,'Team name must be 2 to 60 characters');
 if(teamForUserEvent(S,actor.id,ev.id))fail(409,'You already belong to a team for this competition');
 if(activeEntryForUser(S,actor.id,ev.id))fail(409,'You already have an active entry for this event');
 const team={id:uid('team'),eventId:ev.id,eventCode:ev.code,name:clean,captainId:actor.id,memberIds:[actor.id],locked:false,activeEntryId:null,registrationStatus:'Not entered',createdAt:iso(now),updatedAt:iso(now)};
 S.teams.push(team);expirePendingForUserCompetition(S,actor.id,ev.id,now,team.id);
 return teamView(S,team);
}
export function invite(S,actor,teamId,email,now){
 requireParticipant(actor);const team=teamById(S,teamId);if(!team)fail(404,'Team not found');
 if(team.captainId!==actor.id)fail(403,'Only the team captain can invite members');
 if(team.locked)fail(409,'Team roster is locked by an active entry');
 const ev=requireOpenEvent(S,team.eventId,'competition');requireOpen(ev,now);
 if(team.memberIds.length>=MAX_TEAM)fail(409,'Team already has the maximum of 4 accepted members');
 const clean=String(email||'').trim().toLowerCase();if(!clean)fail(400,'Invitee email is required');
 const recipient=S.users.find(u=>String(u.email).toLowerCase()===clean);
 if(!recipient)fail(404,'No registered participant uses that email');
 if(recipient.role!=='participant')fail(400,'Only registered participants can be invited');
 if(team.memberIds.includes(recipient.id))fail(409,'That participant is already in this team');
 if(teamForUserEvent(S,recipient.id,ev.id))fail(409,'That participant already belongs to a team for this competition');
 if(activeEntryForUser(S,recipient.id,ev.id))fail(409,'That participant already has an active entry for this event');
 if(S.invitations.some(i=>i.teamId===team.id&&i.recipientId===recipient.id&&i.status==='pending'))fail(409,'That participant already has an outstanding invitation to this team');
 const inv={id:uid('inv'),teamId:team.id,eventId:ev.id,eventCode:ev.code,senderId:actor.id,recipientId:recipient.id,status:'pending',createdAt:iso(now),outcomeAt:null};
 S.invitations.push(inv);
 notify(S,recipient.id,'invitation_received',ev,`You were invited to join team ${team.name} for ${ev.code}. An invitation does not reserve a place.`,now,{teamId:team.id,invitationId:inv.id});
 return invitationView(S,inv);
}
export function revokeInvitation(S,actor,invitationId,now){
 const inv=S.invitations.find(i=>i.id===invitationId);if(!inv)fail(404,'Invitation not found');
 const team=teamById(S,inv.teamId);if(!team||team.captainId!==actor.id)fail(403,'Only the team captain can revoke this invitation');
 if(inv.status!=='pending')fail(409,`Invitation is already ${inv.status}`);
 inv.status='revoked';inv.outcomeAt=iso(now);const ev=eventById(S,inv.eventId);
 notify(S,inv.recipientId,'invitation_revoked',ev,`Your invitation to team ${team.name} for ${ev.code} was revoked.`,now,{teamId:team.id,invitationId:inv.id});
 return invitationView(S,inv);
}
export function respondInvitation(S,actor,invitationId,accept,now){
 requireParticipant(actor);const inv=S.invitations.find(i=>i.id===invitationId);if(!inv)fail(404,'Invitation not found');
 if(inv.recipientId!==actor.id)fail(403,'Only the invitation recipient can accept or decline it');
 if(inv.status!=='pending')fail(409,`Invitation is already ${inv.status}`);
 const team=teamById(S,inv.teamId);if(!team)fail(404,'Team not found');
 const ev=requireOpenEvent(S,inv.eventId,'competition');
 if(!accept){
  inv.status='declined';inv.outcomeAt=iso(now);
  notify(S,team.captainId,'invitation_declined',ev,`${actor.name} declined the invitation to team ${team.name} for ${ev.code}.`,now,{teamId:team.id,invitationId:inv.id});
  return invitationView(S,inv);
 }
 requireOpen(ev,now);
 if(team.locked)fail(409,'Team roster is locked by an active entry');
 if(team.memberIds.length>=MAX_TEAM)fail(409,'Team already has the maximum of 4 accepted members');
 if(teamForUserEvent(S,actor.id,ev.id))fail(409,'You already belong to a team for this competition');
 if(activeEntryForUser(S,actor.id,ev.id))fail(409,'You already have an active entry for this event');
 team.memberIds.push(actor.id);team.updatedAt=iso(now);
 inv.status='accepted';inv.outcomeAt=iso(now);
 expirePendingForUserCompetition(S,actor.id,ev.id,now,team.id);
 notify(S,team.captainId,'invitation_accepted',ev,`${actor.name} accepted the invitation to team ${team.name} for ${ev.code}.`,now,{teamId:team.id,invitationId:inv.id});
 return invitationView(S,inv);
}
export function leaveTeam(S,actor,teamId,now){
 const team=teamById(S,teamId);if(!team)fail(404,'Team not found');
 if(!team.memberIds.includes(actor.id))fail(403,'You are not a member of this team');
 if(team.locked)fail(409,'Team roster is locked by an active entry');
 const ev=requireOpenEvent(S,team.eventId,'competition');requireOpen(ev,now);
 if(team.captainId===actor.id&&team.memberIds.length>1)fail(409,'Transfer captaincy to another member before leaving');
 team.memberIds=team.memberIds.filter(id=>id!==actor.id);team.updatedAt=iso(now);
 if(team.memberIds.length===0){expireTeamInvitations(S,team,now);S.teams.splice(S.teams.indexOf(team),1);return {left:true,teamId:team.id,dissolved:true}}
 notify(S,team.captainId,'team_member_left',ev,`${actor.name} left team ${team.name} for ${ev.code}.`,now,{teamId:team.id});
 return {left:true,team:teamView(S,team)};
}
export function transferCaptain(S,actor,teamId,memberId,now){
 const team=teamById(S,teamId);if(!team)fail(404,'Team not found');
 if(team.captainId!==actor.id)fail(403,'Only the captain can transfer leadership');
 if(team.locked)fail(409,'Team roster is locked by an active entry');
 const ev=requireOpenEvent(S,team.eventId,'competition');requireOpen(ev,now);
 if(!team.memberIds.includes(memberId))fail(400,'New captain must be an accepted team member');
 if(memberId===actor.id)fail(400,'You are already the captain');
 team.captainId=memberId;team.updatedAt=iso(now);
 notify(S,memberId,'captain_transferred',ev,`You are now captain of team ${team.name} for ${ev.code}.`,now,{teamId:team.id});
 return teamView(S,team);
}
function nextSeq(S){return S.entries.reduce((m,e)=>Math.max(m,e.seq||0),0)+1}
function makeEntry(S,ev,rosterIds,captainId,division,team,now){
 settleEvent(S,ev,now);
 const hasVacancy=vacancies(S,ev)>0;
 const blocked=rosterIds.filter(id=>remainingAllowance(S,id)<=0);
 if(hasVacancy&&blocked.length)fail(409,'A place is available, but confirmation would exceed the 4 confirmed-entry limit for: '+blocked.map(id=>person(S,id).name).join(', '),{blockingMembers:blocked.map(id=>person(S,id))});
 const scheduleConflict=hasVacancy?rosterScheduleConflict(S,ev,rosterIds):null;const status=hasVacancy&&!scheduleConflict?'Confirmed':'Waiting'; // Task 3: clash waits, does not block joining the queue
 const entry={id:uid('ent'),eventId:ev.id,eventCode:ev.code,format:String(ev.format).toLowerCase(),teamId:team?.id||null,teamName:team?.name||null,captainId,originalCaptainId:captainId,rosterIds:[...rosterIds],originalRosterIds:[...rosterIds],division,status,submittedAt:iso(now),originalConfirmedAt:status==='Confirmed'?iso(now):null,confirmedAt:status==='Confirmed'?iso(now):null,withdrawnAt:null,withdrawalReason:null,withdrawnBy:null,expiredAt:null,seq:nextSeq(S),createdAt:iso(now),updatedAt:iso(now)};
 S.entries.push(entry);if(status==='Confirmed')ensureInvoice(S,entry,now); // Task 3 invoice at confirmation
 if(team){team.locked=true;team.activeEntryId=entry.id;team.registrationStatus=status;team.updatedAt=iso(now);expireTeamInvitations(S,team,now)}
 for(const id of rosterIds)notify(S,id,status==='Confirmed'?'initial_confirmed':'initial_waiting',ev,status==='Confirmed'?`Your entry ${entry.id} for ${ev.code} is Confirmed.`:`Your entry ${entry.id} for ${ev.code} is Waiting. Waiting entries do not use your confirmed-entry allowance.`,now,{entryId:entry.id,teamId:team?.id||null});
 return entry;
}
export function submitWorkshop(S,actor,eventId,now){
 requireParticipant(actor);const ev=requireOpenEvent(S,eventId,'workshop');requireOpen(ev,now);
 if(activeEntryForUser(S,actor.id,ev.id))fail(409,'You already have an active entry for this workshop');
 const entry=makeEntry(S,ev,[actor.id],actor.id,actor.academicDivision,null,now);
 return {entry:entryView(S,entry,now),remainingAllowance:remainingAllowance(S,actor.id)};
}
export function submitTeamEntry(S,actor,teamId,now){
 requireParticipant(actor);const team=teamById(S,teamId);if(!team)fail(404,'Team not found');
 if(team.captainId!==actor.id)fail(403,'Only the team captain can enter the team');
 const ev=requireOpenEvent(S,team.eventId,'competition');requireOpen(ev,now);
 if(team.locked||team.activeEntryId)fail(409,'This team already has an active entry for this competition');
 if(team.memberIds.length<MIN_TEAM||team.memberIds.length>MAX_TEAM)fail(409,'A competition team must have 2 to 4 accepted members to enter');
 for(const id of team.memberIds){
  const member=userById(S,id);if(!member||member.role!=='participant')fail(409,'Every team member must be a registered participant');
  const other=activeEntryForUser(S,id,ev.id);if(other)fail(409,`${member.name} already has an active entry for this event`);
 }
 const entry=makeEntry(S,ev,team.memberIds,actor.id,actor.academicDivision,team,now);
 return {entry:entryView(S,entry,now),team:teamView(S,team),remainingAllowance:remainingAllowance(S,actor.id)};
}
export function withdrawEntry(S,actor,entryId,reason,now){
 const entry=S.entries.find(e=>e.id===entryId);if(!entry)fail(404,'Entry not found');
 const ev=eventById(S,entry.eventId);if(!ev)fail(404,'Event not found');
 const isEntrant=entry.format==='workshop'&&entry.rosterIds[0]===actor.id;
 const isCaptain=entry.format==='competition'&&entry.captainId===actor.id;
 const isOwner=actor.role==='organizer'&&ev.organizerId===actor.id;
 if(!isEntrant&&!isCaptain&&!isOwner)fail(403,'Only the workshop entrant, the recorded team captain, or the event owner can withdraw this entry');
 if(entry.status==='Withdrawn'||entry.status==='Expired')return {entry:entryView(S,entry,now),already:true,promotions:[]};
 if(ms(now)>=ms((ev.registrationClosesAt||ev.registrationCloses)))fail(409,'Entries cannot be withdrawn after registration closes');
 const cleanReason=String(reason||'').trim();
 if(isOwner&&!isEntrant&&!isCaptain&&!cleanReason)fail(400,'The event owner must give a reason for withdrawing an entry');
 const wasConfirmed=entry.status==='Confirmed';
 entry.status='Withdrawn';entry.withdrawnAt=iso(now);entry.withdrawalReason=cleanReason||null;entry.withdrawnBy=actor.id;entry.updatedAt=iso(now);
 const team=entry.teamId?teamById(S,entry.teamId):null;
 if(team&&team.activeEntryId===entry.id){team.locked=false;team.activeEntryId=null;team.registrationStatus='Not entered';team.updatedAt=iso(now)}
 for(const id of entry.rosterIds)notify(S,id,'withdrawal',ev,`Entry ${entry.id} for ${ev.code} was withdrawn${cleanReason?'. Reason: '+cleanReason:'.'}`,now,{entryId:entry.id,teamId:entry.teamId,reason:cleanReason||null});
 if(wasConfirmed)applyWithdrawalFinancials(S,entry,actor,now,(actor.id===ev.organizerId||actor.id===ev.ownerId)&&actor.id!==entry.captainId&&actor.id!==entry.participantId?'organizer':'voluntary');
  const promotions=settleAllOpenEvents(S,now).map(e=>entryView(S,e,now));
 return {entry:entryView(S,entry,now),already:false,wasConfirmed,promotions};
}
export function participantDashboard(S,actor,now){
 requireParticipant(actor);
 const events=S.events.filter(e=>(e.state||e.status)==='published').sort((a,b)=>String(a.code).localeCompare(String(b.code))).map(ev=>eventStats(S,ev,now,actor));
 const myEntries=S.entries.filter(e=>e.rosterIds.includes(actor.id)).sort((a,b)=>ms(b.submittedAt)-ms(a.submittedAt)||b.seq-a.seq).map(e=>entryView(S,e,now));
 const myTeams=S.teams.filter(t=>t.memberIds.includes(actor.id)).map(t=>teamView(S,t));
 const received=S.invitations.filter(i=>i.recipientId===actor.id).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt)).map(i=>invitationView(S,i));
 const sent=S.invitations.filter(i=>i.senderId===actor.id).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt)).map(i=>invitationView(S,i));
 const notifications=S.notifications.filter(n=>n.recipientId===actor.id).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt));
 return {events,myEntries,activeEntries:myEntries.filter(e=>['Confirmed','Waiting'].includes(e.status)),history:myEntries,myTeams,invitations:{received,sent},notifications,unreadNotifications:notifications.filter(n=>!n.read).length,confirmedCount:confirmedCountFor(S,actor.id),remainingAllowance:remainingAllowance(S,actor.id),maxConfirmed:MAX_CONFIRMED,now:iso(now)};
}
export function organizerEventView(S,ev,now){
 const stats=eventStats(S,ev,now,null);
 const queue=waitingEntries(S,ev.id).map((e,i)=>({...entryView(S,e,now),queuePosition:i+1}));
 const confirmed=confirmedEntries(S,ev.id).sort((a,b)=>ms(a.confirmedAt||a.submittedAt)-ms(b.confirmedAt||b.submittedAt)).map(e=>entryView(S,e,now));
 const all=S.entries.filter(e=>e.eventId===ev.id).sort((a,b)=>ms(b.submittedAt)-ms(a.submittedAt)).map(e=>entryView(S,e,now));
 const teams=S.teams.filter(t=>t.eventId===ev.id).map(t=>teamView(S,t));
 return {...stats,queue,confirmed,entries:all,teams,blockedClaims:queue.filter(e=>!e.eligible)};
}
export function organizerOverview(S,actor,now){
 if(actor.role!=='organizer')fail(403,'Only organizers can view the organizer registration overview');
 const events=S.events.filter(e=>e.organizerId===actor.id).sort((a,b)=>String(a.code).localeCompare(String(b.code))).map(ev=>organizerEventView(S,ev,now));
 const notifications=S.notifications.filter(n=>n.recipientId===actor.id).sort((a,b)=>ms(b.createdAt)-ms(a.createdAt));
 return {events,notifications,unreadNotifications:notifications.filter(n=>!n.read).length,now:iso(now)};
}
export function adminOverview(S,actor,now){
 if(actor.role!=='admin')fail(403,'Only admins can view the admin registration overview');
 return {events:S.events.slice().sort((a,b)=>String(a.code).localeCompare(String(b.code))).map(ev=>organizerEventView(S,ev,now)),now:iso(now)};
}
export function markNotificationRead(S,actor,id,now){
 const n=S.notifications.find(x=>x.id===id);if(!n)fail(404,'Notification not found');
 if(n.recipientId!==actor.id)fail(403,'You can only mark your own notifications as read');
 if(!n.read){n.read=true;n.readAt=iso(now)}
 return n;
}
export function markAllNotificationsRead(S,actor,now){
 let count=0;for(const n of S.notifications){if(n.recipientId===actor.id&&!n.read){n.read=true;n.readAt=iso(now);count++}}
 return {updated:count};
}
