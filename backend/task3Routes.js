import * as T from './services/task3.js';
import {processClosings} from './services/task2.js';
// Task 3 HTTP API. Every route runs inside ctx.locked (the distributed
// lock), refreshes state first and persists after mutations, exactly like
// Task 2, so two organisers racing for one venue slot cannot both succeed.
export function registerTask3Routes(app,ctx){
  const {auth,locked,state,persist,festivalNow,refresh}=ctx;
  const festival=()=>ctx.festival?ctx.festival():{firstDate:'2027-02-12'};
  const wrap=fn=>locked(async(req,res)=>{
    try{
      if(refresh)await refresh();
      const S=state(),now=festivalNow();
      T.ensureTask3(S);
      const closing=processClosings(S,now);
      const invoicesBefore=S.invoices.length;
      const out=await fn(S,req,now);
      if(req.method!=='GET'||closing.changed||S.invoices.length!==invoicesBefore)await persist();
      res.status(out?.__status||200).json(out?.__body??out);
    }catch(e){
      res.status(e.status||500).json({error:e.message,message:e.message,...(e.details||{})});
    }
  });
  const created=body=>({__status:201,__body:body});
  const role=(...roles)=>(req,res,next)=>roles.includes(req.user?.role)?next():res.status(403).json({error:'Forbidden',message:'Forbidden'});

  // Public 3-day programme (no sign-in). Browse by ?day=1..3 and ?venue=CODE.
  app.get('/api/task3/program',wrap((S,req,now)=>T.publicProgram(S,festival(),now,{day:req.query.day,venue:req.query.venue})));
  app.get('/api/task3/venues',wrap(S=>({venues:T.listVenues(S)})));
  app.get('/api/task3/events/:id/allocation',wrap((S,req)=>T.currentAllocation(S,req.params.id,festival())));

  // Participant schedule + invoices / simulated payment.
  app.get('/api/task3/my-schedule',auth,wrap((S,req,now)=>T.participantSchedule(S,req.user,festival(),now)));
  app.get('/api/task3/invoices',auth,wrap((S,req,now)=>({invoices:T.listInvoices(S,req.user,now)})));
  app.get('/api/task3/invoices/:id',auth,wrap((S,req,now)=>T.getInvoice(S,req.user,req.params.id,now)));
  app.post('/api/task3/invoices/:id/pay',auth,wrap((S,req,now)=>T.payInvoice(S,req.user,req.params.id,req.body||{},now)));

  // Admin venues + dashboard.
  app.post('/api/task3/venues',auth,role('admin'),wrap((S,req,now)=>created(T.createVenue(S,req.user,req.body||{},now))));
  app.put('/api/task3/venues/:id',auth,role('admin'),wrap((S,req,now)=>T.updateVenue(S,req.user,req.params.id,req.body||{},now)));
  app.patch('/api/task3/venues/:id',auth,role('admin'),wrap((S,req,now)=>T.updateVenue(S,req.user,req.params.id,req.body||{},now)));
  app.delete('/api/task3/venues/:id',auth,role('admin'),wrap((S,req)=>T.deleteVenue(S,req.user,req.params.id)));
  app.get('/api/task3/admin/dashboard',auth,role('admin'),wrap((S,req,now)=>T.adminDashboard(S,req.user,festival(),now)));

  // Organiser scheduling (owned events only) + judge assignment.
  app.get('/api/task3/organizer/dashboard',auth,role('organizer','admin'),wrap((S,req,now)=>T.organizerDashboard(S,req.user,festival(),now)));
  app.get('/api/task3/judges',auth,role('organizer','admin'),wrap(S=>({judges:T.listJudges(S)})));
  app.post('/api/task3/events/:id/schedule/preview',auth,role('organizer'),wrap((S,req)=>T.previewSchedule(S,req.user,req.params.id,req.body||{},festival())));
  app.put('/api/task3/events/:id/schedule',auth,role('organizer'),wrap((S,req,now)=>T.scheduleEvent(S,req.user,req.params.id,req.body||{},festival(),now)));
  app.post('/api/task3/events/:id/schedule',auth,role('organizer'),wrap((S,req,now)=>T.scheduleEvent(S,req.user,req.params.id,req.body||{},festival(),now)));
  app.delete('/api/task3/events/:id/schedule',auth,role('organizer'),wrap((S,req)=>T.unscheduleEvent(S,req.user,req.params.id)));
  app.post('/api/task3/events/:id/judges',auth,role('organizer','admin'),wrap((S,req,now)=>created(T.assignJudge(S,req.user,req.params.id,req.body?.judgeId,now))));
  app.delete('/api/task3/events/:id/judges/:judgeId',auth,role('organizer','admin'),wrap((S,req)=>T.removeJudge(S,req.user,req.params.id,req.params.judgeId)));
}
