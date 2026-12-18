import * as T from './services/task2.js';
export function registerTask2Routes(app,ctx){
 const {auth,locked,state,persist,festivalNow,refresh}=ctx;
 const wrap=fn=>locked(async(req,res)=>{
  try{
   if(refresh)await refresh();const S=state(),now=festivalNow();
   const closing=T.processClosings(S,now);
   const out=await fn(S,req,now);
   if(req.method!=='GET'||closing.changed)await persist();
   res.status(out?.__status||200).json(out?.__body??out);
  }catch(e){
   res.status(e.status||500).json({error:e.message,message:e.message,blockingMembers:e.blockingMembers||undefined});
  }
 });
 const created=body=>({__status:201,__body:body});
 app.get('/api/task2/dashboard',auth,wrap((S,req,now)=>T.participantDashboard(S,req.user,now)));
 app.get('/api/task2/events',auth,wrap((S,req,now)=>({events:S.events.filter(e=>(e.state||e.status)==='published').sort((a,b)=>String(a.code).localeCompare(String(b.code))).map(ev=>T.eventStats(S,ev,now,req.user.role==='participant'?req.user:null)),remainingAllowance:req.user.role==='participant'?T.remainingAllowance(S,req.user.id):null,now:new Date(now).toISOString()})));
 app.get('/api/task2/events/:code',auth,wrap((S,req,now)=>{const ev=T.eventById(S,req.params.code);if(!ev||(ev.state||ev.status)!=='published')T.fail(404,'Published event not found');return T.eventStats(S,ev,now,req.user.role==='participant'?req.user:null)}));
 app.post('/api/task2/workshops/:eventId/entries',auth,wrap((S,req,now)=>created(T.submitWorkshop(S,req.user,req.params.eventId,now))));
 app.post('/api/task2/teams',auth,wrap((S,req,now)=>created({team:T.createTeam(S,req.user,req.body?.eventId,req.body?.name,now)})));
 app.get('/api/task2/teams/mine',auth,wrap((S,req)=>({teams:S.teams.filter(t=>t.memberIds.includes(req.user.id)).map(t=>T.teamView(S,t))})));
 app.get('/api/task2/teams/:id',auth,wrap((S,req)=>{const t=T.teamById(S,req.params.id);if(!t)T.fail(404,'Team not found');const ev=T.eventById(S,t.eventId);if(!t.memberIds.includes(req.user.id)&&req.user.role!=='admin'&&ev?.organizerId!==req.user.id)T.fail(403,'You cannot view this team');return {team:T.teamView(S,t)}}));
 app.post('/api/task2/teams/:id/invitations',auth,wrap((S,req,now)=>created({invitation:T.invite(S,req.user,req.params.id,req.body?.email,now)})));
 app.post('/api/task2/teams/:id/leave',auth,wrap((S,req,now)=>T.leaveTeam(S,req.user,req.params.id,now)));
 app.post('/api/task2/teams/:id/transfer-captain',auth,wrap((S,req,now)=>({team:T.transferCaptain(S,req.user,req.params.id,req.body?.memberId,now)})));
 app.post('/api/task2/teams/:id/entries',auth,wrap((S,req,now)=>created(T.submitTeamEntry(S,req.user,req.params.id,now))));
 app.get('/api/task2/invitations',auth,wrap((S,req)=>({received:S.invitations.filter(i=>i.recipientId===req.user.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).map(i=>T.invitationView(S,i)),sent:S.invitations.filter(i=>i.senderId===req.user.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).map(i=>T.invitationView(S,i))})));
 app.post('/api/task2/invitations/:id/revoke',auth,wrap((S,req,now)=>({invitation:T.revokeInvitation(S,req.user,req.params.id,now)})));
 app.post('/api/task2/invitations/:id/accept',auth,wrap((S,req,now)=>({invitation:T.respondInvitation(S,req.user,req.params.id,true,now)})));
 app.post('/api/task2/invitations/:id/decline',auth,wrap((S,req,now)=>({invitation:T.respondInvitation(S,req.user,req.params.id,false,now)})));
 app.get('/api/task2/entries/mine',auth,wrap((S,req,now)=>({entries:S.entries.filter(e=>e.rosterIds.includes(req.user.id)).sort((a,b)=>new Date(b.submittedAt)-new Date(a.submittedAt)||b.seq-a.seq).map(e=>T.entryView(S,e,now)),remainingAllowance:req.user.role==='participant'?T.remainingAllowance(S,req.user.id):null})));
 app.get('/api/task2/entries/:id',auth,wrap((S,req,now)=>{const e=S.entries.find(x=>x.id===req.params.id);if(!e)T.fail(404,'Entry not found');const ev=T.eventById(S,e.eventId);if(!e.rosterIds.includes(req.user.id)&&req.user.role!=='admin'&&ev?.organizerId!==req.user.id)T.fail(403,'You cannot view this entry');return {entry:T.entryView(S,e,now)}}));
 app.post('/api/task2/entries/:id/withdraw',auth,wrap((S,req,now)=>T.withdrawEntry(S,req.user,req.params.id,req.body?.reason,now)));
 app.get('/api/task2/notifications',auth,wrap((S,req)=>{const notifications=S.notifications.filter(n=>n.recipientId===req.user.id).sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));return {notifications,unread:notifications.filter(n=>!n.read).length}}));
 app.post('/api/task2/notifications/read-all',auth,wrap((S,req,now)=>T.markAllNotificationsRead(S,req.user,now)));
 app.post('/api/task2/notifications/:id/read',auth,wrap((S,req,now)=>({notification:T.markNotificationRead(S,req.user,req.params.id,now)})));
 app.get('/api/task2/organizer/overview',auth,wrap((S,req,now)=>T.organizerOverview(S,req.user,now)));
 app.get('/api/task2/organizer/events/:id',auth,wrap((S,req,now)=>{if(req.user.role!=='organizer')T.fail(403,'Only organizers can view this');const ev=T.eventById(S,req.params.id);if(!ev)T.fail(404,'Event not found');if(ev.organizerId!==req.user.id)T.fail(403,'Organizers can only view their own events');return T.organizerEventView(S,ev,now)}));
 app.get('/api/task2/admin/overview',auth,wrap((S,req,now)=>T.adminOverview(S,req.user,now)));
}
