import assert from 'node:assert';
import * as T from '../backend/services/task2.js';
let passed=0;const ok=(name,fn)=>{fn();passed++;console.log('PASS',passed,name)};
const throws=(fn,msg)=>assert.throws(fn,e=>e.message.includes(msg));
let n=0;
const user=(div='A',role='participant')=>{n++;return{id:'u'+n,name:'User '+n,email:'u'+n+'@test.local',role,academicDivision:div}};
const ev=(code,format,capacity,organizerId='org1',closes='2027-01-20T00:00:00.000Z')=>({id:code.toLowerCase(),code,title:code+' title',format,category:'Test',capacity,status:'published',organizerId,registrationOpens:'2026-12-01T00:00:00.000Z',registrationCloses:closes,startsAt:'2027-02-12T00:00:00.000Z',endsAt:'2027-02-12T02:00:00.000Z',venue:'COMSATS',description:''});
const state=(users,events)=>({users,events,teams:[],invitations:[],entries:[],notifications:[]});
const now='2026-12-17T15:45:00.000Z';
const at=s=>new Date(new Date(now).getTime()+s*1000).toISOString();
function teamWith(S,captain,members,event,name='Team '+captain.id){
 const t=T.createTeam(S,captain,event.id,name,now);
 for(const m of members){const inv=T.invite(S,captain,t.id,m.email,now);T.respondInvitation(S,m,inv.id,true,now)}
 return S.teams.find(x=>x.id===t.id);
}
// 1 workshop registration + allowance + notification
{
 const a=user('C'),S=state([a],[ev('WS-1','workshop',2)]);
 const r=T.submitWorkshop(S,a,'ws-1',now);
 ok('workshop registration confirmed',()=>{assert.equal(r.entry.status,'Confirmed');assert.equal(r.remainingAllowance,3);assert.equal(S.notifications.filter(x=>x.type==='initial_confirmed').length,1)});
 ok('duplicate active workshop entry rejected unchanged',()=>{const before=JSON.stringify(S);throws(()=>T.submitWorkshop(S,a,'ws-1',at(1)),'already have an active entry');assert.equal(JSON.stringify(S),before)});
}
// full waiting, division priority, same-minute ordering, blocked retains, promotion
{
 const cap=user('A'),b=user('B'),a2=user('A'),c=user('C'),c2=user('C');
 const S=state([cap,b,a2,c,c2],[ev('WS-2','workshop',1)]);
 const first=T.submitWorkshop(S,cap,'ws-2',now).entry;
 T.submitWorkshop(S,b,'ws-2',at(10));T.submitWorkshop(S,a2,'ws-2',at(20));
 const cEntry=T.submitWorkshop(S,c,'ws-2',at(30)).entry;
 const c2Entry=T.submitWorkshop(S,c2,'ws-2',at(35)).entry;
 ok('full workshop entries wait',()=>assert.equal(cEntry.status,'Waiting'));
 ok('division priority C>A>B and same-minute precise order',()=>assert.deepEqual(T.waitingEntries(S,'ws-2').map(e=>e.rosterIds[0]),[c.id,c2.id,a2.id,b.id]));
 const w=T.withdrawEntry(S,cap,first.id,'',at(60));
 ok('promotion on withdrawal preserves id and submission time',()=>{const p=S.entries.find(e=>e.id===cEntry.id);assert.equal(p.status,'Confirmed');assert.equal(p.submittedAt,cEntry.submittedAt);assert.ok(p.confirmedAt> p.submittedAt);assert.equal(w.promotions.length,1)});
 ok('repeat withdrawal has no effect or notice',()=>{const before=JSON.stringify(S);const r=T.withdrawEntry(S,cap,first.id,'again',at(61));assert.equal(r.already,true);assert.equal(JSON.stringify(S),before)});
}
// teams and invitations
{
 const cap=user('C'),m1=user('A'),m2=user('B'),m3=user('A'),m4=user('B'),other=user('C');
 const comp=ev('CP-1','competition',2),comp2=ev('CP-2','competition',2);
 const S=state([cap,m1,m2,m3,m4,other],[comp,comp2]);
 const team=T.createTeam(S,cap,comp.id,'Alpha',now);
 ok('team create with captain counting toward max',()=>{assert.equal(team.members.length,1);assert.equal(team.captain.id,cap.id)});
 const inv=T.invite(S,cap,team.id,m1.email,now);
 ok('invite by email does not reserve place',()=>{assert.equal(inv.status,'pending');assert.equal(T.occupancy(S,comp.id),0);assert.ok(S.notifications.some(x=>x.recipientId===m1.id&&x.type==='invitation_received'))});
 ok('duplicate outstanding invitation rejected',()=>throws(()=>T.invite(S,cap,team.id,m1.email,now),'already has an outstanding invitation'));
 ok('only recipient can accept',()=>throws(()=>T.respondInvitation(S,m2,inv.id,true,now),'Only the invitation recipient'));
 T.respondInvitation(S,m1,inv.id,true,now);
 ok('accept invitation joins roster and notifies captain',()=>{assert.equal(S.teams[0].memberIds.length,2);assert.ok(S.notifications.some(x=>x.recipientId===cap.id&&x.type==='invitation_accepted'))});
 const inv2=T.invite(S,cap,team.id,m2.email,now);T.respondInvitation(S,m2,inv2.id,false,now);
 ok('decline invitation notifies captain',()=>assert.ok(S.notifications.some(x=>x.type==='invitation_declined')));
 const inv3=T.invite(S,cap,team.id,m2.email,now);T.revokeInvitation(S,cap,inv3.id,now);
 ok('revoke outstanding invitation notifies invitee',()=>assert.ok(S.notifications.some(x=>x.recipientId===m2.id&&x.type==='invitation_revoked')));
 ok('one team per competition',()=>throws(()=>T.createTeam(S,m1,comp.id,'Second',now),'already belong to a team'));
 const t2=T.createTeam(S,m1,comp2.id,'Beta',now);
 ok('different teams in different competitions allowed',()=>assert.equal(t2.eventCode,'CP-2'));
 // fill Alpha to 4 then max
 for(const m of [m2,m3]){const i=T.invite(S,cap,team.id,m.email,now);T.respondInvitation(S,m,i.id,true,now)}
 ok('max team size 4 enforced on invite',()=>{assert.equal(S.teams.find(t=>t.id===team.id).memberIds.length,4);throws(()=>T.invite(S,cap,team.id,m4.email,now),'maximum of 4')});
 ok('non-captain cannot invite or submit',()=>{throws(()=>T.invite(S,m1,team.id,other.email,now),'Only the team captain');throws(()=>T.submitTeamEntry(S,m1,team.id,now),'Only the team captain')});
 const sub=T.submitTeamEntry(S,cap,team.id,now);
 ok('captain submits all accepted members and locks roster',()=>{assert.equal(sub.entry.status,'Confirmed');assert.equal(sub.entry.roster.length,4);assert.equal(S.teams.find(t=>t.id===team.id).locked,true)});
 ok('locked roster cannot leave or invite',()=>{throws(()=>T.leaveTeam(S,m1,team.id,now),'locked');throws(()=>T.invite(S,cap,team.id,other.email,now),'locked')});
 const w=T.withdrawEntry(S,cap,sub.entry.id,'',at(10));
 ok('team withdrawal unlocks roster',()=>{assert.equal(S.teams.find(t=>t.id===team.id).locked,false);assert.equal(w.entry.status,'Withdrawn')});
 ok('leadership transfer then former captain can leave',()=>{T.transferCaptain(S,cap,team.id,m1.id,now);assert.equal(S.teams.find(t=>t.id===team.id).captainId,m1.id);T.leaveTeam(S,cap,team.id,now);assert.ok(!S.teams.find(t=>t.id===team.id).memberIds.includes(cap.id))});
}
// allowance: max 4 confirmed, waiting despite full, decline when place available
{
 const a=user('C');const events=[1,2,3,4,5,6].map(i=>ev('WS-A'+i,'workshop',1));
 const filler=user('A');const S=state([a,filler],events);
 for(let i=1;i<=4;i++)T.submitWorkshop(S,a,'ws-a'+i,at(i));
 ok('max 4 confirmed festival-wide',()=>{assert.equal(T.remainingAllowance(S,a.id),0)});
 ok('place available but allowance full is declined with no entry or notice',()=>{const before=JSON.stringify(S);throws(()=>T.submitWorkshop(S,a,'ws-a5',at(5)),'4 confirmed-entry limit');assert.equal(JSON.stringify(S),before)});
 T.submitWorkshop(S,filler,'ws-a6',now);
 const w=T.submitWorkshop(S,a,'ws-a6',at(6));
 ok('waiting allowed despite full allowance and uses no allowance',()=>{assert.equal(w.entry.status,'Waiting');assert.equal(T.remainingAllowance(S,a.id),0)});
}
// blocked head retains position, eligible behind promoted, organizer blocking view
{
 const holder=user('A'),blocked=user('C'),eligible=user('B');
 const events=[ev('WS-B1','workshop',1),ev('WS-B2','workshop',5),ev('WS-B3','workshop',5),ev('WS-B4','workshop',5),ev('WS-B5','workshop',5)];
 const org={id:'org1',name:'Org',email:'org@test.local',role:'organizer',academicDivision:'A'};
 const S=state([holder,blocked,eligible,org],events);
 for(const code of ['ws-b2','ws-b3','ws-b4','ws-b5'])T.submitWorkshop(S,blocked,code,now);
 const first=T.submitWorkshop(S,holder,'ws-b1',now).entry;
 const blockedEntry=T.submitWorkshop(S,blocked,'ws-b1',at(5)).entry;
 const eligibleEntry=T.submitWorkshop(S,eligible,'ws-b1',at(6)).entry;
 T.withdrawEntry(S,holder,first.id,'',at(10));
 ok('blocked entry retains queue position while eligible behind is promoted',()=>{assert.equal(S.entries.find(e=>e.id===blockedEntry.id).status,'Waiting');assert.equal(S.entries.find(e=>e.id===eligibleEntry.id).status,'Confirmed');assert.equal(T.waitingEntries(S,'ws-b1')[0].id,blockedEntry.id)});
 const view=T.organizerOverview(S,org,now);
 ok('organizer sees ordered queue rosters and blocking members for own events',()=>{const e=view.events.find(x=>x.code==='WS-B1');assert.equal(e.blockedClaims.length,1);assert.equal(e.blockedClaims[0].blockingMembers[0].id,blocked.id);assert.ok(e.confirmed[0].roster.length)});
 const otherOrg={...org,id:'org2',email:'org2@test.local'};
 ok('organizer ownership isolation',()=>{assert.equal(T.organizerOverview(S,otherOrg,now).events.length,0);throws(()=>T.withdrawEntry(S,otherOrg,eligibleEntry.id,'reason',at(11)),'Only the workshop entrant')});
 ok('owner withdrawal requires reason and notifies with reason',()=>{throws(()=>T.withdrawEntry(S,org,eligibleEntry.id,'',at(11)),'must give a reason');T.withdrawEntry(S,org,eligibleEntry.id,'Venue change',at(12));assert.ok(S.notifications.some(x=>x.type==='withdrawal'&&x.reason==='Venue change'))});
}
// smallest capacity first across open events on withdrawal freeing allowance
{
 const a=user('C'),h1=user('A'),h2=user('A');
 const big=ev('WS-C9','workshop',9),small=ev('WS-C2','workshop',2),free=ev('WS-C1','workshop',5);
 const S=state([a,h1,h2],[big,small,free,ev('WS-C3','workshop',5),ev('WS-C4','workshop',5),ev('WS-C5','workshop',5)]);
 // a confirmed in 4 events, waiting in big (submitted first) and small
 const mine=[];for(const c of ['ws-c1','ws-c3','ws-c4','ws-c5'])mine.push(T.submitWorkshop(S,a,c,now).entry);
 T.submitWorkshop(S,h1,'ws-c9',now);for(let i=0;i<8;i++){const u=user('B');S.users.push(u);T.submitWorkshop(S,u,'ws-c9',at(i+1))}
 T.submitWorkshop(S,h2,'ws-c2',now);const u2=user('B');S.users.push(u2);T.submitWorkshop(S,u2,'ws-c2',at(1));
 const bigWait=T.submitWorkshop(S,a,'ws-c9',at(20)).entry;
 const smallWait=T.submitWorkshop(S,a,'ws-c2',at(21)).entry;
 // free one place in both big and small by owner? withdraw holders (still blocked by allowance)
 T.withdrawEntry(S,h1,S.entries.find(e=>e.eventId==='ws-c9'&&e.rosterIds[0]===h1.id).id,'',at(30));
 T.withdrawEntry(S,h2,S.entries.find(e=>e.eventId==='ws-c2'&&e.rosterIds[0]===h2.id).id,'',at(31));
 // now free allowance by withdrawing one confirmed; settlement must choose small capacity first
 T.withdrawEntry(S,a,mine[0].id,'',at(32));
 ok('smallest entry capacity settles first across open events',()=>{assert.equal(S.entries.find(e=>e.id===smallWait.id).status,'Confirmed');assert.equal(S.entries.find(e=>e.id===bigWait.id).status,'Waiting')});
}
// invitation expiry on join/form, waiting/invitation expiry at closing, multiple closings chronological
{
 const cap1=user('C'),cap2=user('A'),joiner=user('B'),holder=user('A');
 const comp=ev('CP-X','competition',1,'org1','2027-01-10T00:00:00.000Z');
 const ws=ev('WS-X','workshop',1,'org1','2027-01-05T00:00:00.000Z');
 const S=state([cap1,cap2,joiner,holder],[comp,ws]);
 const t1=T.createTeam(S,cap1,comp.id,'One',now);
 const inv=T.invite(S,cap1,t1.id,joiner.email,now);
 T.createTeam(S,joiner,comp.id,'JoinerTeam',now);
 ok('forming a team expires other pending invitations for that competition',()=>assert.equal(S.invitations.find(i=>i.id===inv.id).status,'expired'));
 // waiting expiry + unlock + confirmed stands, multiple closings
 const cap3=user('C'),mate=user('A'),cap4=user('B'),mate2=user('A');
 S.users.push(cap3,mate,cap4,mate2);
 const teamA=teamWith(S,cap3,[mate],comp,'Ateam');
 const entryA=T.submitTeamEntry(S,cap3,teamA.id,now).entry;
 const teamB=teamWith(S,cap4,[mate2],comp,'Bteam');
 const entryB=T.submitTeamEntry(S,cap4,teamB.id,at(5)).entry;
 T.submitWorkshop(S,holder,'ws-x',now);const waitWs=T.submitWorkshop(S,joiner,'ws-x',at(5)).entry;
 const res=T.processClosings(S,'2027-01-15T00:00:00.000Z',now);
 ok('multiple closings processed chronologically',()=>assert.deepEqual(res.processed,['WS-X','CP-X']));
 ok('waiting expires and team unlocks at closing, confirmations stand',()=>{assert.equal(S.entries.find(e=>e.id===entryB.id).status,'Expired');assert.equal(S.teams.find(t=>t.id===teamB.id).locked,false);assert.equal(S.entries.find(e=>e.id===entryA.id).status,'Confirmed');assert.equal(S.entries.find(e=>e.id===waitWs.id).status,'Expired')});
 ok('waiting expiry notification dated at closing',()=>assert.ok(S.notifications.some(x=>x.type==='waiting_expired'&&x.createdAt==='2027-01-05T00:00:00.000Z')));
}
// notifications read persistence (state-level) and history
{
 const a=user('C'),S=state([a],[ev('WS-N','workshop',1)]);
 const e=T.submitWorkshop(S,a,'ws-n',now).entry;
 const dash=T.participantDashboard(S,a,now);
 ok('history shows entry id code roster captain submission confirmation status',()=>{const h=dash.history[0];assert.equal(h.id,e.id);assert.equal(h.eventCode,'WS-N');assert.equal(h.originalRoster[0].id,a.id);assert.equal(h.originalCaptain.id,a.id);assert.ok(h.submittedAt&&h.confirmedAt);assert.equal(h.status,'Confirmed')});
 const note=S.notifications[0];T.markNotificationRead(S,a,note.id,at(10));
 ok('notification mark read persists in stored state',()=>{assert.equal(S.notifications[0].read,true);assert.equal(T.participantDashboard(S,a,now).unreadNotifications,0)});
 ok('cannot mark another user notification read',()=>throws(()=>T.markNotificationRead(S,{...a,id:'someone-else'},note.id,now),'only mark your own'));
}
// invalid / unauthorized unchanged, simultaneous serialized requests
{
 const a=user('C'),b=user('A'),org={id:'org9',name:'Org9',email:'o9@test.local',role:'organizer',academicDivision:'A'};
 const S=state([a,b,org],[ev('WS-S','workshop',1)]);
 ok('unauthorized role entry rejected unchanged',()=>{const before=JSON.stringify(S);throws(()=>T.submitWorkshop(S,org,'ws-s',now),'Only participants');assert.equal(JSON.stringify(S),before)});
 ok('invalid event rejected unchanged',()=>{const before=JSON.stringify(S);throws(()=>T.submitWorkshop(S,a,'nope',now),'not found');assert.equal(JSON.stringify(S),before)});
 // serialized critical section simulation: sequential application of simultaneous requests
 const results=[a,b].map(u=>T.submitWorkshop(S,u,'ws-s',now).entry.status);
 ok('simultaneous requests for last place: one confirmed one waiting',()=>assert.deepEqual(results,['Confirmed','Waiting']));
 ok('capacity never exceeded',()=>assert.equal(T.occupancy(S,'ws-s'),1));
}
// fresh entry after withdrawal gets new id, no former priority
{
 const a=user('C'),b=user('B'),S=state([a,b],[ev('WS-F','workshop',1)]);
 const first=T.submitWorkshop(S,a,'ws-f',now).entry;
 T.withdrawEntry(S,a,first.id,'',at(10));
 const second=T.submitWorkshop(S,b,'ws-f',at(11)).entry;
 const third=T.submitWorkshop(S,a,'ws-f',at(12)).entry;
 ok('fresh entry after withdrawal has new id and queues normally',()=>{assert.notEqual(third.id,first.id);assert.equal(second.status,'Confirmed');assert.equal(third.status,'Waiting')});
}
console.log('TASK2_TESTS_PASSED',passed);
