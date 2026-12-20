import {AdminPaymentsPage,OrganizerAttendancePage,JudgePage,ParticipantStatement} from './task3Page2.jsx';
import {eventImg} from './eventImages.js';
import {PublicResultsPage,ParticipantResultsPage,OrganizerResultsPage,AdminPage3Page} from './task3Page3.jsx';
import React,{useEffect,useState} from 'react';
// Task 3 UI: public programme, participant schedule/invoices, organiser
// scheduling with conflict preview, admin venues. Dark theme classes (t2-*)
// are reused from the existing design; t3-* additions live in styles.css.
async function api(path,options={}){
  const token=localStorage.getItem('utf-token');
  const res=await fetch(path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{}),...(options.headers||{})}});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){const e=new Error(data.message||data.error||'Request failed');e.data=data;e.status=res.status;throw e;}
  return data;
}
const rs=n=>`Rs ${Number(n||0).toLocaleString('en-PK')}`;
function SessionLine({session}){
  if(!session)return <span className="t2-badge">Awaiting allocation (unscheduled)</span>;
  return <span>Day {session.day} · {session.date} · {session.startTime}-{session.endTime} PKT · {session.venue?.code} - {session.venue?.name}</span>;
}
function EventCard({event,go}){
  return <article className="card t3-card">
    <img className="t3-card-img" src={eventImg(event)} alt={event.title}/>
    <div className="t2-row"><strong>{event.code}</strong><span className="t2-badge">{event.format}</span>
      <span className="t2-badge ok">{event.remainingPlaces} places remaining</span></div>
    <h3>{event.title}</h3><p className="t2-muted">{event.description}</p>
    <p><SessionLine session={event.session}/></p>
    <p className="t2-muted">Fee {rs(event.fee)} · Capacity {event.capacity} · Requires {event.requiredSeats} seats
      {event.judges?.length?` · Judges: ${event.judges.map(j=>j.name).join(', ')}`:''}</p>
    <p>{event.registrationAvailable?<span className="t2-badge ok">Registration available</span>:<span className="t2-badge">Registration closed</span>}
      {' '}<button className="t2-btn" onClick={()=>go(`/events/${event.id}`)}>Open event</button></p>
  </article>;
}
function ProgramPage({go}){
  const [data,setData]=useState(null),[day,setDay]=useState(''),[venue,setVenue]=useState(''),[error,setError]=useState('');
  const load=()=>{const q=new URLSearchParams();if(day)q.set('day',day);if(venue)q.set('venue',venue);
    api(`/api/task3/program?${q}`).then(setData).catch(e=>setError(e.message));};
  useEffect(()=>{load();},[day,venue]);
  if(error)return <div className="t2-alert">{error}</div>;
  if(!data)return <p>Loading programme...</p>;
  return <section className="t2-wrap"><div className="t2-head"><div><h1>Festival Programme</h1>
    <p className="t2-muted">3 days from {data.festival.firstDate} · All times Asia/Karachi (PKT), 09:00-18:00</p></div></div>
    <div className="t2-form t3-filters">
      <label>Day<select value={day} onChange={e=>setDay(e.target.value)}><option value="">All days</option>
        {data.festival.days.map(d=><option key={d.day} value={d.day}>Day {d.day} - {d.date}</option>)}</select></label>
      <label>Venue<select value={venue} onChange={e=>setVenue(e.target.value)}><option value="">All venues</option>
        {data.venues.map(v=><option key={v.id} value={v.code}>{v.code} - {v.name} ({v.seats} seats)</option>)}</select></label>
    </div>
    {data.days.map(d=><div key={d.day}><h2>Day {d.day} · {d.date}</h2>
      {d.events.length?<div className="t2-grid">{d.events.map(e=><EventCard key={e.id} event={e} go={go}/>)}</div>
        :<p className="t2-muted">No scheduled sessions match this filter.</p>}</div>)}
    <h2>Awaiting allocation</h2><p className="t2-muted">Published events not yet assigned a venue and time. Registration remains available where shown.</p>
    {data.awaitingAllocation.length?<div className="t2-grid">{data.awaitingAllocation.map(e=><EventCard key={e.id} event={e} go={go}/>)}</div>
      :<p className="t2-muted">Every published event is scheduled.</p>}
  </section>;
}
function InvoiceCard({invoice,reload}){
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const pay=async()=>{setBusy(true);setError('');try{await api(`/api/task3/invoices/${invoice.id}/pay`,{method:'POST',body:JSON.stringify({amount:invoice.outstanding,reference})});reload();}
    catch(e){setError(e.message);}finally{setBusy(false);}};
  return <article className="card t3-card"><div className="t2-row"><strong>{invoice.number}</strong>
    <span className="t2-badge">{invoice.eventCode}</span><span className={invoice.status==='settled'?'t2-badge ok':'t2-badge'}>{invoice.status}</span></div>
    <h3>{invoice.eventTitle}</h3>
    <p className="t2-muted">Fee {rs(invoice.fee)}{invoice.discountPercent?` · ${invoice.discountPercent}% early-confirmation discount`:''}
      {' '}· Amount due {rs(invoice.amountDue)} · Outstanding {rs(invoice.outstanding)}</p>
    <p className="t2-muted">Payer: {invoice.payerName} · Original confirmation: {new Date(invoice.originalConfirmedAt).toLocaleString()}
      {' '}· Midpoint: {invoice.midpoint?new Date(invoice.midpoint).toLocaleString():'-'}</p>
    <p><SessionLine session={invoice.session}/></p>
    {invoice.payment&&<p className="t2-muted">Simulated payment {rs(invoice.payment.amount)} at {new Date(invoice.payment.paidAt).toLocaleString()}. No real payment was taken.</p>}
    {error&&<div className="t2-alert">{error}</div>}
    {invoice.pendingSubmission&&<p>Pending verification: {invoice.pendingSubmission.reference}</p>}{invoice.canPay&&<><input placeholder="Unique payment reference" value={reference} onChange={e=>setReference(e.target.value)}/><button className="t2-btn" disabled={busy||!reference.trim()} onClick={pay}>Submit {rs(invoice.outstanding)} for verification</button></>}
  </article>;
}
function ScheduleList({title,items,empty}){
  return <div><h2>{title}</h2>{items.length?<div className="t2-grid">{items.map(x=><article key={x.entryId} className="card t3-card">
    <div className="t2-row"><strong>{x.eventCode}</strong><span className="t2-badge">{x.status}</span></div><h3>{x.eventTitle}</h3>
    <p><SessionLine session={x.session}/></p>
    {x.invoice&&<p className="t2-muted">Invoice {x.invoice.number}: {rs(x.invoice.outstanding)} outstanding ({x.invoice.status})</p>}
  </article>)}</div>:<p className="t2-muted">{empty}</p>}</div>;
}
function MySchedulePage(){
  const [data,setData]=useState(null),[invoices,setInvoices]=useState([]),[error,setError]=useState('');
  const load=()=>{api('/api/task3/my-schedule').then(setData).catch(e=>setError(e.message));
    api('/api/task3/invoices').then(d=>setInvoices(d.invoices)).catch(e=>setError(e.message));};
  useEffect(()=>{load();},[]);
  if(error)return <div className="t2-alert">{error}</div>;
  if(!data)return <p>Loading your schedule...</p>;
  return <section className="t2-wrap"><h1>My Schedule &amp; Invoices</h1>
    <ScheduleList title="Confirmed sessions (time order)" items={data.confirmed} empty="No scheduled confirmed sessions yet."/>
    <ScheduleList title="Confirmed but unscheduled" items={data.unscheduled} empty="No unscheduled confirmed entries."/>
    <ScheduleList title="Waiting list" items={data.waiting} empty="You are not on any waiting list."/>
    <ParticipantStatement/><h2>Invoices</h2><p className="t2-muted">One invoice per confirmed entry. Simulated payments only - no real money moves.</p>
    {invoices.length?<div className="t2-grid">{invoices.map(i=><InvoiceCard key={i.id} invoice={i} reload={load}/>)}</div>
      :<p className="t2-muted">No invoices yet.</p>}
  </section>;
}
const TIMES=Array.from({length:19},(_,i)=>{const m=540+i*30;return `${String(Math.floor(m/60)).padStart(2,'0')}:${m%60?'30':'00'}`;});
function ConflictList({conflicts}){
  if(!conflicts?.length)return null;
  return <div className="t2-alert"><strong>Scheduling conflicts - original allocation unchanged:</strong>
    <ul>{conflicts.map((c,i)=><li key={i}>{c.message||`${c.type}: ${c.eventCode||''} Day ${c.day||''} ${c.startTime||''}-${c.endTime||''}`}</li>)}</ul></div>;
}
function OrganizerPage(){
  const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [form,setForm]=useState({});const [conflicts,setConflicts]=useState([]);
  const load=()=>api('/api/task3/organizer/dashboard').then(setData).catch(e=>setError(e.message));
  useEffect(()=>{load();},[]);
  if(error&&!data)return <div className="t2-alert">{error}</div>;
  if(!data)return <p>Loading organiser dashboard...</p>;
  const set=(id,k,v)=>setForm(f=>({...f,[id]:{...(f[id]||{}),[k]:v}}));
  const bodyFor=ev=>{const f=form[ev.id]||{};return {venueId:f.venueId||ev.session?.venueId||data.venues[0]?.id,
    day:Number(f.day||ev.session?.day||1),startTime:f.startTime||ev.session?.startTime||'09:00',
    endTime:f.endTime||ev.session?.endTime||'10:00',expectedVersion:ev.version||0};};
  const preview=async ev=>{setConflicts([]);setError('');try{const p=await api(`/api/task3/events/${ev.id}/schedule/preview`,{method:'POST',body:JSON.stringify(bodyFor(ev))});
    setConflicts(p.conflicts);setNotice(p.ok?`${ev.code}: no conflicts, safe to schedule.`:'');}catch(e){setError(e.message);setConflicts(e.data?.conflicts||[]);}};
  const save=async ev=>{setConflicts([]);setError('');try{const out=await api(`/api/task3/events/${ev.id}/schedule`,{method:'PUT',body:JSON.stringify(bodyFor(ev))});
    setNotice(`${ev.code} scheduled (version ${out.session.version}); ${out.notified} confirmed participant(s) notified.`);load();}
    catch(e){setError(e.message);setConflicts(e.data?.conflicts||[]);if(e.data?.currentAllocation)setNotice('Current allocation reloaded - review and retry.');load();}};
  const judge=async(ev,judgeId,remove=false)=>{try{await api(`/api/task3/events/${ev.id}/judges${remove?`/${judgeId}`:''}`,
    {method:remove?'DELETE':'POST',body:remove?undefined:JSON.stringify({judgeId})});load();}
    catch(e){setError(e.message);setConflicts(e.data?.conflicts||[]);}};
  return <section className="t2-wrap"><h1>Organiser Scheduling</h1>
    <p className="t2-muted">Assign each owned event one venue, one festival day, 09:00-18:00 PKT on the hour/half hour. Scheduled events can move but cannot revert to unscheduled.</p>
    {notice&&<div className="t2-alert ok">{notice}</div>}{error&&<div className="t2-alert">{error}</div>}<ConflictList conflicts={conflicts}/>
    {!data.venues.length&&<div className="t2-alert">No venues yet - an admin must create venues first.</div>}
    <div className="t2-grid">{data.events.map(ev=>{const f=form[ev.id]||{};return <article key={ev.id} className="card t3-card">
      <div className="t2-row"><strong>{ev.code}</strong><span className="t2-badge">{ev.format}</span><span className="t2-badge">v{ev.version||0}</span></div>
      <h3>{ev.title}</h3><p><SessionLine session={ev.session}/></p>
      <p className="t2-muted">Capacity {ev.capacity} · Requires {ev.requiredSeats} seats · {ev.remainingPlaces} places remaining · {ev.waiting} waiting</p>
      <div className="t2-form">
        <label>Venue<select value={f.venueId||ev.session?.venueId||''} onChange={e=>set(ev.id,'venueId',e.target.value)}>
          <option value="">Select venue</option>{data.venues.map(v=><option key={v.id} value={v.id}>{v.code} - {v.name} ({v.seats} seats)</option>)}</select></label>
        <label>Day<select value={f.day||ev.session?.day||1} onChange={e=>set(ev.id,'day',e.target.value)}>
          {[1,2,3].map(d=><option key={d} value={d}>Day {d}</option>)}</select></label>
        <label>Start<select value={f.startTime||ev.session?.startTime||'09:00'} onChange={e=>set(ev.id,'startTime',e.target.value)}>
          {TIMES.slice(0,-1).map(t=><option key={t}>{t}</option>)}</select></label>
        <label>End<select value={f.endTime||ev.session?.endTime||'10:00'} onChange={e=>set(ev.id,'endTime',e.target.value)}>
          {TIMES.slice(1).map(t=><option key={t}>{t}</option>)}</select></label>
      </div>
      <p><button className="t2-btn" onClick={()=>preview(ev)}>Preview conflicts</button>{' '}
        <button className="t2-btn" onClick={()=>save(ev)}>{ev.session?'Move session':'Schedule event'}</button></p>
      <p className="t2-muted">Judges: {ev.judgeAssignments?.length?ev.judgeAssignments.map(j=><span key={j.judgeId}>{j.name}{' '}
        <button className="t2-btn" onClick={()=>judge(ev,j.judgeId,true)}>Remove</button>{' '}</span>):'none assigned'}</p>
      <div className="t2-form"><label>Assign judge<select id={`judge-${ev.id}`} defaultValue="">
        <option value="">Select judge</option>{data.judges.map(j=><option key={j.id} value={j.id}>{j.name}</option>)}</select></label>
        <button className="t2-btn" onClick={()=>{const v=document.getElementById(`judge-${ev.id}`).value;if(v)judge(ev,v);}}>Assign</button></div>
    </article>;})}</div></section>;
}
function AdminVenuesPage(){
  const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [form,setForm]=useState({code:'',name:'',seats:''});const [edits,setEdits]=useState({});
  const load=()=>api('/api/task3/admin/dashboard').then(setData).catch(e=>setError(e.message));
  useEffect(()=>{load();},[]);
  if(error&&!data)return <div className="t2-alert">{error}</div>;
  if(!data)return <p>Loading admin dashboard...</p>;
  const create=async e=>{e.preventDefault();try{await api('/api/task3/venues',{method:'POST',body:JSON.stringify({...form,seats:Number(form.seats)})});
    setForm({code:'',name:'',seats:''});setNotice('Venue created.');load();}catch(err){setError(err.message);}};
  const update=async v=>{const f=edits[v.id]||{};try{await api(`/api/task3/venues/${v.id}`,{method:'PUT',
    body:JSON.stringify({code:f.code??v.code,name:f.name??v.name,seats:Number(f.seats??v.seats)})});setNotice(`${v.code} updated.`);load();}
    catch(err){setError(err.message+(err.data?.affected?` Affected: ${err.data.affected.map(a=>`${a.eventCode} needs ${a.requiredSeats}`).join(', ')}`:''));}};
  const remove=async v=>{try{await api(`/api/task3/venues/${v.id}`,{method:'DELETE'});load();}catch(err){setError(err.message);}};
  return <section className="t2-wrap"><h1>Admin: Venues &amp; Programme</h1>
    <p className="t2-muted">Invoices: {data.invoices.count} · Outstanding {rs(data.invoices.outstanding)} · Settled {data.invoices.settled}
      {' '}· Awaiting allocation: {data.awaitingAllocation.map(e=>e.code).join(', ')||'none'}</p>
    {notice&&<div className="t2-alert ok">{notice}</div>}{error&&<div className="t2-alert">{error}</div>}
    <form className="card t2-form" onSubmit={create}><h2>Create venue</h2>
      <label>Code<input required value={form.code} onChange={e=>setForm({...form,code:e.target.value})} placeholder="LAB-A"/></label>
      <label>Name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Computer Lab A"/></label>
      <label>Seats<input required type="number" min="1" step="1" value={form.seats} onChange={e=>setForm({...form,seats:e.target.value})}/></label>
      <button className="t2-btn">Create venue</button></form>
    <div className="t2-grid">{data.venues.map(v=>{const f=edits[v.id]||{};const set=(k,val)=>setEdits(x=>({...x,[v.id]:{...f,[k]:val}}));
      return <article key={v.id} className="card t3-card"><div className="t2-row"><strong>{v.code}</strong>
        <span className="t2-badge">{v.allocatedSessions} session(s)</span></div><h3>{v.name}</h3>
        <p className="t2-muted">{v.allocatedEvents?.map(a=>`${a.eventCode} Day ${a.day} ${a.startTime}-${a.endTime} (needs ${a.requiredSeats})`).join(' · ')||'No allocations'}</p>
        <div className="t2-form"><label>Code<input value={f.code??v.code} onChange={e=>set('code',e.target.value)}/></label>
          <label>Name<input value={f.name??v.name} onChange={e=>set('name',e.target.value)}/></label>
          <label>Seats<input type="number" min="1" step="1" value={f.seats??v.seats} onChange={e=>set('seats',e.target.value)}/></label></div>
        <p><button className="t2-btn" onClick={()=>update(v)}>Save venue</button>{' '}
          <button className="t2-btn" onClick={()=>remove(v)}>Delete</button></p></article>;})}</div>
    <h2>Scheduled sessions</h2>{data.sessions.length?<ul>{data.sessions.map(s=><li key={s.id}>{s.eventCode} - Day {s.day} {s.date} {s.startTime}-{s.endTime} PKT at {s.venueCode} (v{s.version})</li>)}</ul>
      :<p className="t2-muted">No sessions scheduled yet.</p>}
  </section>;
}
export function Task3Page({user,path,go}){
  if(path==='/program')return <ProgramPage go={go}/>;if(path==='/results')return <PublicResultsPage/>;
  if(!user)return <section className="t2-wrap"><h1>Sign in required</h1><p>Please sign in to view this page.</p>
    <button className="t2-btn" onClick={()=>go('/login')}>Sign in</button></section>;
  if(path==='/admin/payments')return user.role==='admin'?<AdminPaymentsPage/>:<p>Admins only.</p>;
  if(path==='/organizer/attendance')return (user.role==='organizer'||user.role==='admin')?<OrganizerAttendancePage/>:<p>Organizers only.</p>;
  if(path==='/judge/competitions')return (user.role==='judge'||user.role==='admin')?<JudgePage/>:<p>Judges only.</p>;if(path==='/my-results')return <ParticipantResultsPage/>;if(path==='/organizer/results')return (user.role==='organizer'||user.role==='admin')?<OrganizerResultsPage/>:<p>Organizers only.</p>;if(path==='/admin/appeals')return user.role==='admin'?<AdminPage3Page/>:<p>Admins only.</p>;
  if(path==='/admin/payments')return user.role==='admin'?<AdminPaymentsPage/>:<p>Admins only.</p>;
  if(path==='/organizer/attendance')return (user.role==='organizer'||user.role==='admin')?<OrganizerAttendancePage/>:<p>Organizers only.</p>;
  if(path==='/judge/competitions')return (user.role==='judge'||user.role==='admin')?<JudgePage/>:<p>Judges only.</p>;if(path==='/my-results')return <ParticipantResultsPage/>;if(path==='/organizer/results')return (user.role==='organizer'||user.role==='admin')?<OrganizerResultsPage/>:<p>Organizers only.</p>;if(path==='/admin/appeals')return user.role==='admin'?<AdminPage3Page/>:<p>Admins only.</p>;
  if(path==='/admin/venues')return user.role==='admin'?<AdminVenuesPage/>:<p>Admins only.</p>;
  if(path==='/organizer/schedule')return user.role==='organizer'||user.role==='admin'?<OrganizerPage/>:<p>Organisers only.</p>;
  return <MySchedulePage/>;
}
