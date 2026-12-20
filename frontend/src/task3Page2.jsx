import React,{useEffect,useState} from 'react';
import {eventImg} from './eventImages.js';
const API=import.meta.env.VITE_API_URL||'';
async function api(path,options={}){
  const token=localStorage.getItem('utf-token');
  const res=await fetch(API+path,{headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...options});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error(data.message||data.error||'Request failed');
  return data;
}
const money=n=>'Rs '+Number(n||0).toLocaleString('en-PK');
const tx=prefix=>prefix+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function useLoad(path){
  const [data,setData]=useState(null),[error,setError]=useState(''),[msg,setMsg]=useState('');
  const load=()=>api(path).then(setData).catch(e=>setError(e.message));
  useEffect(()=>{load();},[path]);
  return {data,error,msg,setMsg,setError,load};
}
export function AdminPaymentsPage(){
  const {data,error,msg,setMsg,setError,load}=useLoad('/api/task3/admin/page2');
  const [reasons,setReasons]=useState({}),[refund,setRefund]=useState({}),[cancelReason,setCancelReason]=useState({});
  async function act(path,body,label){try{await api(path,{method:'POST',body:JSON.stringify(body||{})});setError("");setMsg(label);load();}catch(e){setError(e.message);}}
  if(error)return <div className="t2-alert">{error}</div>;
  if(!data)return <p>Loading payments...</p>;
  return <section className="t2-wrap"><h1>Pending Payments, Cancellation &amp; Refunds</h1>
    {msg&&<div className="t2-alert">{msg}</div>}
    <h2>Awaiting decision ({data.pendingPayments.length})</h2>
    <div className="t2-grid">{data.pendingPayments.map(p=><article className="t2-card t3-card" key={p.id}>
      <h3>{p.eventCode} {p.eventTitle}</h3><p>Invoice {p.invoiceNumber} - {money(p.amount)}</p>
      <p>Reference: <b>{p.reference}</b></p><p className="t2-muted">Submitted {new Date(p.submittedAt).toLocaleString()}</p>
      <input placeholder="Rejection reason" value={reasons[p.id]||''} onChange={e=>setReasons({...reasons,[p.id]:e.target.value})}/>
      <div className="t3-filters"><button onClick={()=>act('/api/task3/admin/payments/'+p.id+'/verify',{transactionId:tx('verify')},'Payment verified')}>Verify</button>
      <button onClick={()=>act('/api/task3/admin/payments/'+p.id+'/reject',{reason:reasons[p.id],transactionId:tx('reject')},'Payment rejected')}>Reject</button></div>
    </article>)}</div>{!data.pendingPayments.length&&<p className="t2-muted">No pending payments.</p>}
    <h2>Payment history</h2><div className="t2-grid">{data.payments.map(p=><article className="t2-card t3-card" key={p.id}>
      <img className="t3-card-img" src={eventImg(p)} alt={p.eventCode||p.reference}/><p><b>{p.reference}</b> - {p.status} - {money(p.amount)}</p>
      <p className="t2-muted">{p.eventCode} {p.verifiedBeforeCancellation?'Verified before cancellation':p.awaitingDecision?'Awaiting decision':p.rejectionReason||p.voidReason||''}</p></article>)}</div>
    <h2>Refund installments</h2><div className="t2-grid">{data.refunds.map(i=><article className="t2-card t3-card" key={i.id}>
      <img className="t3-card-img" src={eventImg(i)} alt={i.eventCode}/><h3>{i.eventCode} {i.number}</h3><p>Entitlement {money(i.refundEntitlement)} - refunded {money(i.refundedAmount)} - unpaid {money(i.unpaidRefund)}</p>
      {(i.installments||[]).map(r=><p className="t2-muted" key={r.id}>{r.transactionId}: {money(r.amount)}</p>)}
      {i.unpaidRefund>0&&<><input type="number" placeholder="Installment amount" value={refund[i.id]?.amount||''} onChange={e=>setRefund({...refund,[i.id]:{...refund[i.id],amount:e.target.value}})}/>
      <input placeholder="Distinct transaction ID" value={refund[i.id]?.transactionId||''} onChange={e=>setRefund({...refund,[i.id]:{...refund[i.id],transactionId:e.target.value}})}/>
      <button onClick={()=>act('/api/task3/admin/invoices/'+i.id+'/refunds',{amount:Number(refund[i.id]?.amount),transactionId:refund[i.id]?.transactionId},'Refund installment settled')}>Settle refund</button></>}
    </article>)}</div>{!data.refunds.length&&<p className="t2-muted">No refund entitlements.</p>}
    <h2>Cancel published event</h2><div className="t2-grid">{data.events.map(ev=><article className="t2-card t3-card" key={ev.id}>
      <img className="t3-card-img" src={eventImg(ev)} alt={ev.title||ev.code}/>
      <h3>{ev.code} {ev.title}</h3><p>{ev.format} - {ev.state} - attendance {ev.attendanceStatus}</p>
      {ev.state==='published'&&ev.attendanceStatus==='not_open'&&<><input placeholder="Cancellation reason" value={cancelReason[ev.id]||''} onChange={e=>setCancelReason({...cancelReason,[ev.id]:e.target.value})}/>
      <button onClick={()=>act('/api/task3/admin/events/'+ev.id+'/cancel',{reason:cancelReason[ev.id],transactionId:tx('cancel')},'Event cancelled')}>Cancel event</button></>}
      {ev.cancellation&&<p className="t2-muted">Cancelled: {ev.cancellation.reason}</p>}
    </article>)}</div>
    <h2>Financial history</h2>{data.history.slice(0,30).map(h=><p className="t2-muted" key={h.id}>{new Date(h.createdAt).toLocaleString()} - {h.type} {h.amount?money(h.amount):''} {h.reference||h.transactionId||''}</p>)}
  </section>;
}
export function ParticipantStatement(){
  const {data,error}=useLoad('/api/task3/my-statement');
  if(error||!data)return null;
  return <><h2>Payment, Withdrawal &amp; Refund History</h2>
    {data.invoices.map(i=><article className="t2-card t3-card" key={i.id}><img className="t3-card-img" src={eventImg(i)} alt={i.eventCode||i.number}/><p><b>{i.number}</b> {i.eventCode} - {i.status}</p>
      <p>Verified {money(i.verifiedPaid)} - refund entitlement {money(i.refundEntitlement)} - refunded {money(i.refundedAmount)} - unpaid refund {money(i.unpaidRefund)}</p>
      {(i.submissions||[]).map(s=><p className="t2-muted" key={s.id}>{s.reference}: {s.status}{s.rejectionReason?' - '+s.rejectionReason:''}</p>)}
      {(i.installments||[]).map(r=><p className="t2-muted" key={r.id}>Refund {r.transactionId}: {money(r.amount)}</p>)}</article>)}
    <h3>Notifications</h3>{data.notifications.slice(0,20).map(n=><p className="t2-muted" key={n.id}><b>{n.title}</b> - {n.body}</p>)}
  </>;
}
export function OrganizerAttendancePage(){
  const dash=useLoad('/api/task3/organizer/dashboard');
  const judges=useLoad('/api/task3/judges');
  const [selected,setSelected]=useState(''),[attendance,setAttendance]=useState(null),[marks,setMarks]=useState({}),[judgeIds,setJudgeIds]=useState([]),[msg,setMsg]=useState(''),[error,setError]=useState('');
  const events=dash.data?.events||[];
  async function loadAttendance(id){setSelected(id);try{const a=await api('/api/task3/events/'+id+'/attendance');setAttendance(a);const m={};for(const e of a.entries||[])m[e.entryId]={...e.marks};setMarks(m);}catch(e){setError(e.message);}}
  async function act(path,body,label){try{const r=await api(path,{method:'POST',body:JSON.stringify(body||{})});setError("");setMsg(label);if(r.entries)setAttendance(r);else if(selected)loadAttendance(selected);dash.load();}catch(e){setError(e.message);}}
  if(dash.error)return <div className="t2-alert">{dash.error}</div>;
  return <section className="t2-wrap"><h1>Attendance, Judges &amp; Withdrawal</h1>{msg&&<div className="t2-alert">{msg}</div>}{error&&<div className="t2-alert">{error}</div>}
    <div className="t2-grid">{events.map(ev=><article className="t2-card t3-card" key={ev.id}>
      <img className="t3-card-img" src={eventImg(ev)} alt={ev.title||ev.code}/>
      <h3>{ev.code} {ev.title}</h3><p>{ev.format} - {ev.session?`Day ${ev.session.day} ${ev.session.startTime}-${ev.session.endTime} ${ev.session.venueCode}`:'Awaiting allocation'}</p>
      <button onClick={()=>loadAttendance(ev.id)}>Open attendance panel</button></article>)}</div>
    {attendance&&<><h2>{attendance.eventCode} attendance: {attendance.status}</h2>
      {attendance.status==='not_open'&&<button onClick={()=>act('/api/task3/events/'+selected+'/attendance/open',{},'Attendance opened')}>Open attendance (after registration closes)</button>}
      {(attendance.entries||[]).map(e=><article className="t2-card t3-card" key={e.entryId}>
        <h3>{e.teamName||e.entryId}</h3><p>{e.fullySettled?'Fully settled':'Not fully settled - members cannot be present'}</p>
        <p className="t2-muted">Qualification: {e.qualification.qualified?'Qualified':e.qualification.excludedReason} ({e.qualification.presentCount}/{e.qualification.requiredHeadcount})</p>
        {e.memberIds.map(m=><label key={m} style={{display:'block'}}><input type="checkbox" disabled={attendance.status==='final'} checked={marks[e.entryId]?.[m]===true} onChange={ev2=>setMarks({...marks,[e.entryId]:{...marks[e.entryId],[m]:ev2.target.checked}})}/> {m}{m===e.captainId?' (captain)':''} present</label>)}
      </article>)}
      {attendance.status==='open'&&<div className="t3-filters"><button onClick={()=>act('/api/task3/events/'+selected+'/attendance/save',{marks},'Attendance saved')}>Save attendance</button>
      <button onClick={()=>act('/api/task3/events/'+selected+'/attendance/final',{marks,transactionId:tx('attendance')},'Attendance finalized')}>Finalize attendance</button></div>}
      <h2>Select exactly 3 judges (competition)</h2>
      {(judges.data?.judges||[]).map(j=><label key={j.id} style={{display:'block'}}><input type="checkbox" checked={judgeIds.includes(j.id)} onChange={e=>setJudgeIds(e.target.checked?[...judgeIds,j.id]:judgeIds.filter(x=>x!==j.id))}/> {j.name||j.email} ({j.id})</label>)}
      <button onClick={()=>act('/api/task3/events/'+selected+'/judges/set',{judgeIds},'Judges assigned')}>Assign exactly 3 judges</button>
      <p className="t2-muted">Withdrawal is available from the organizer dashboard entry actions; voluntary withdrawal creates 90% refund entitlement and organizer withdrawal creates full verified refund entitlement.</p>
    </>}
  </section>;
}
export function JudgePage(){const[items,setItems]=useState([]);const[scores,setScores]=useState({});const[own,setOwn]=useState([]);const[error,setError]=useState('');const[msg,setMsg]=useState('');async function load(){try{const d=await api('/api/task3/judge/competitions');setItems(d.competitions||[]);const e=await api('/api/task3/judge/evaluations');setOwn(e.evaluations||[])}catch(err){setError(err.message)}}useEffect(()=>{load()},[]);const key=(c,t)=>c.eventId+':'+t.entryId;function setScore(c,t,field,value){const k=key(c,t);setScores({...scores,[k]:{...(scores[k]||{}),[field]:value}})}async function send(c,t,mode){try{const v=scores[key(c,t)]||{};const body={design:v.design!==undefined&&v.design!==''?Number(v.design):undefined,execution:v.execution!==undefined&&v.execution!==''?Number(v.execution):undefined,impact:v.impact!==undefined&&v.impact!==''?Number(v.impact):undefined,note:v.note||''};await api('/api/task3/judge/events/'+c.eventId+'/entries/'+t.entryId+'/evaluation/'+mode,{method:'POST',body:JSON.stringify(body)});setError("");setMsg(mode==='draft'?'Private draft saved.':'Evaluation submitted.');load()}catch(err){setError(err.message)}}return <section><h1>Assigned Competitions</h1><p className="t2-muted">Whole scores 0-100 for Design (35%), Execution (20%) and Impact (45%). Drafts are private; you may revise your own submitted evaluation before publication. Unfinished revisions never replace the submitted version.</p>{msg&&<p>{msg}</p>}{error&&<p className="error">{error}</p>}{!items.length&&<p>No assigned competitions.</p>}{items.map(c=><article className="t3-card" key={c.eventId}><img className="t3-card-img" src={eventImg(c)} alt={c.title||c.code}/><h2>{c.code} {c.title}</h2><p>{c.session?c.session.day+' '+(c.session.start||c.session.startTime)+'-'+(c.session.end||c.session.endTime)+'  -  '+c.session.venueName:'Awaiting allocation'}  -  Attendance: {c.attendanceStatus||'not opened'}</p><p>Your progress: {c.progress?.submitted||0} submitted, {c.progress?.drafts||0} drafts</p><h3>Eligible teams</h3>{(c.eligibleTeams||[]).map(t=>{const mine=own.find(e=>e.eventId===c.eventId&&e.entryId===t.entryId);const v=scores[key(c,t)]||{};return <div className="t3-card" key={t.entryId}><strong>{t.teamName||t.entryId}</strong>{mine?.submittedCriteria&&<p>Submitted: Design {mine.submittedCriteria.design}  -  Execution {mine.submittedCriteria.execution}  -  Impact {mine.submittedCriteria.impact}  -  Versions {mine.versions.length}</p>}{mine?.draftCriteria&&<p>Draft revision: {JSON.stringify(mine.draftCriteria)}</p>}<div className="t3-filters">{['design','execution','impact'].map(f=><input key={f} type="number" min="0" max="100" step="1" placeholder={f} value={v[f]??''} onChange={e=>setScore(c,t,f,e.target.value)}/>)}<input placeholder="Private note" value={v.note||''} onChange={e=>setScore(c,t,'note',e.target.value)}/><button onClick={()=>send(c,t,'draft')}>Save private draft</button><button onClick={()=>send(c,t,'submit')}>{mine?.status==='submitted'?'Submit revision':'Submit scores'}</button></div></div>})}<h3>Excluded teams</h3>{(c.excludedTeams||c.teams?.filter(t=>!t.qualified)||[]).map(t=><p key={t.entryId}>{t.teamName||t.entryId}: {t.reason||t.exclusionReason||'Not qualified'}  -  No rank</p>)}</article>)}</section>}
