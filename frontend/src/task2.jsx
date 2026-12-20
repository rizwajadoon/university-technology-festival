const EVENT_IMAGES={UTF001:'/assets/images/ai-tools.jpg',UTF002:'/assets/images/web-development.jpg',UTF003:'/assets/images/robotics-competition.jpg',UTF004:'/assets/images/cybersecurity.jpg',UTF005:'/assets/images/data-science.jpg',UTF006:'/assets/images/mobile-app.jpg',UTF007:'/assets/images/hackathon.jpg',UTF008:'/assets/images/cloud-computing.jpg',UTF009:'/assets/images/design-competition.jpg',UTF010:'/assets/images/iot.jpg',UTF011:'/assets/images/blockchain.jpg',UTF012:'/assets/images/game-development.jpg'};const eventImg=ev=>ev.imageUrl||EVENT_IMAGES[ev.code]||'/assets/images/festival-hero.jpg';import React,{useEffect,useState} from 'react';
async function api(path,options={}){
 const token=localStorage.getItem('utf-token');
 const res=await fetch(path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(options.headers||{})}});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.message||data.error||('Request failed '+res.status));
 return data;
}
const fmt=d=>d?new Date(d).toLocaleString('en-GB',{timeZone:'Asia/Karachi',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'—';
const cap=s=>s?s[0].toUpperCase()+s.slice(1):'';
function Badge({children,tone}){return <span className={'t2-badge '+(tone||'')}>{children}</span>}
function Status({value}){const tone=value==='Confirmed'||value==='Open'||value==='accepted'?'ok':value==='Waiting'||value==='Upcoming'||value==='pending'?'warn':value==='Withdrawn'||value==='Expired'||value==='Closed'||value==='declined'||value==='revoked'||value==='expired'?'bad':'';return <Badge tone={tone}>{value}</Badge>}
function useData(loader,deps=[]){
 const [data,setData]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const reload=async()=>{setLoading(true);try{setData(await loader());setError('')}catch(e){setError(e.message)}finally{setLoading(false)}};
 useEffect(()=>{reload()},deps);
 return {data,error,loading,reload,setData};
}
function Shell({title,sub,error,success,children}){
 return <main className="t2-wrap"><div className="t2-head"><div><p className="t2-kicker">Task 2 · Registration, teams & waiting lists</p><h1>{title}</h1>{sub&&<p className="t2-muted">{sub}</p>}</div></div>
 {error&&<div className="t2-alert bad" role="alert">{error}</div>}{success&&<div className="t2-alert ok" role="status">{success}</div>}{children}</main>;
}
function SubNav({path,go,unread}){
 const links=[['/participant','Events & allowance'],['/participant/registrations','My Registrations'],['/participant/teams','My Teams'],['/participant/invitations','Invitations'],['/participant/notifications','Notifications'+(unread?' ('+unread+')':'')],['/participant/history','Entry History']];
 return <nav className="t2-subnav" aria-label="Participant registration">{links.map(([to,label])=><button key={to} className={path===to?'active':''} onClick={()=>go(to)}>{label}</button>)}</nav>;
}
function EventCard({ev,go}){
 return <article className="t2-card"><img className="t2-event-img" src={eventImg(ev)} alt={ev.title}/><div className="t2-row"><Badge>{ev.code}</Badge><Badge>{cap(ev.format)}</Badge><Status value={ev.registrationState}/></div>
 <h3>{ev.title}</h3><p className="t2-muted">{ev.category} · {ev.venue||'COMSATS University Islamabad, Dhamdhour Campus'}</p>
 <div className="t2-stats"><span>Capacity <b>{ev.capacity}</b></span><span>Occupied <b>{ev.occupancy}</b></span><span>Vacancies <b>{ev.vacancies}</b></span><span>Queue <b>{ev.queueSize}</b></span></div>
 <p className="t2-muted">Registration closes {fmt(ev.registrationCloses)} (Asia/Karachi)</p>
 {ev.myEntry&&<p>Your entry <b>{ev.myEntry.id}</b> <Status value={ev.myEntry.status}/>{ev.myEntry.queuePosition?' · queue #'+ev.myEntry.queuePosition:''}</p>}
 {ev.myTeam&&<p>Your team <b>{ev.myTeam.name}</b> · {ev.myTeam.members.length}/4 members · {ev.myTeam.registrationStatus}</p>}
 <button className="t2-btn" onClick={()=>go('/participant/events/'+ev.code)}>View event & register</button></article>;
}
function EntryCard({entry,onWithdraw,busy}){
 return <article className="t2-card"><div className="t2-row"><Badge>{entry.eventCode}</Badge><Badge>{cap(entry.format)}</Badge><Status value={entry.status}/>{entry.queuePosition&&<Badge tone="warn">Queue #{entry.queuePosition} of {entry.queueSize}</Badge>}</div>
 <h3>{entry.eventTitle}</h3><p>Entry ID <b>{entry.id}</b>{entry.teamName?' · Team '+entry.teamName:''} · Division {entry.division}</p>
 <p className="t2-muted">Original roster: {entry.originalRoster.map(p=>p.name+' ('+p.division+')').join(', ')}<br/>Captain: {entry.originalCaptain.name}<br/>Submitted {fmt(entry.submittedAt)}<br/>Confirmed {fmt(entry.confirmedAt)}{entry.withdrawnAt&&<><br/>Withdrawn {fmt(entry.withdrawnAt)}{entry.withdrawalReason?' · '+entry.withdrawalReason:''}</>}{entry.expiredAt&&<><br/>Expired {fmt(entry.expiredAt)}</>}</p>
 {entry.blockingMembers?.length>0&&entry.status==='Waiting'&&<p className="t2-alert warn">Blocked by confirmed-entry limit: {entry.blockingMembers.map(p=>p.name).join(', ')}</p>}
 {onWithdraw&&['Confirmed','Waiting'].includes(entry.status)&&<button className="t2-btn danger" disabled={busy} onClick={()=>onWithdraw(entry)}>Withdraw entry</button>}
 </article>;
}
export function ParticipantTask2({user,path,go}){
 const {data,error,loading,reload}=useData(()=>api('/api/task2/dashboard'),[path]);
 const [success,setSuccess]=useState(''),[busy,setBusy]=useState(false),[actionError,setActionError]=useState('');
 const act=async(fn,msg)=>{setBusy(true);setActionError('');setSuccess('');try{await fn();setSuccess(msg);await reload()}catch(e){setActionError(e.message)}finally{setBusy(false)}};
 const withdraw=entry=>{if(window.confirm('Withdraw entry '+entry.id+' for '+entry.eventCode+'?'))act(()=>api('/api/task2/entries/'+entry.id+'/withdraw',{method:'POST',body:JSON.stringify({})}),'Entry withdrawn. Waiting claims were settled in priority order.')};
 if(loading&&!data)return <Shell title="Participant registration"><p>Loading your registration dashboard…</p></Shell>;
 if(!data)return <Shell title="Participant registration" error={error}><button className="t2-btn" onClick={reload}>Retry</button></Shell>;
 const detailCode=path.startsWith('/participant/events/')?decodeURIComponent(path.split('/')[3]||''):null;
 const detail=detailCode?data.events.find(e=>e.code===detailCode):null;
 return <Shell title="Participant dashboard" sub={'Signed in as '+user.name+' · Division '+user.academicDivision+' · Festival clock '+fmt(data.now)} error={actionError||error} success={success}>
 <SubNav path={path} go={go} unread={data.unreadNotifications}/>
 <section className="t2-summary"><div><span>Remaining confirmed allowance</span><b>{data.remainingAllowance} / {data.maxConfirmed}</b></div><div><span>Confirmed entries</span><b>{data.confirmedCount}</b></div><div><span>Active entries</span><b>{data.activeEntries.length}</b></div><div><span>Unread notifications</span><b>{data.unreadNotifications}</b></div></section>
 {detailCode&&<EventDetail ev={detail} data={data} user={user} go={go} act={act} busy={busy} withdraw={withdraw}/>}
 {!detailCode&&path==='/participant'&&<><h2>Published events</h2><p className="t2-muted">Each workshop entry is individual. Each competition entry is one team of 2–4. Waiting entries do not use your confirmed allowance.</p><div className="t2-grid">{data.events.map(ev=><EventCard key={ev.id} ev={ev} go={go}/>)}</div></>}
 {path==='/participant/registrations'&&<><h2>My Registrations</h2>{data.activeEntries.length?<div className="t2-grid">{data.activeEntries.map(e=><EntryCard key={e.id} entry={e} onWithdraw={withdraw} busy={busy}/>)}</div>:<p className="t2-empty">No active entries yet. Open an event to request a place or join its waiting list.</p>}</>}
 {path==='/participant/history'&&<><h2>Entry History</h2>{data.history.length?<div className="t2-grid">{data.history.map(e=><EntryCard key={e.id} entry={e}/>)}</div>:<p className="t2-empty">No entry history yet.</p>}</>}
 {path==='/participant/teams'&&<TeamsView data={data} user={user} act={act} busy={busy} go={go}/>}
 {path==='/participant/invitations'&&<InvitationsView data={data} act={act} busy={busy}/>}
 {path==='/participant/notifications'&&<NotificationsView notifications={data.notifications} act={act} busy={busy}/>}
 </Shell>;
}
function EventDetail({ev,data,user,go,act,busy,withdraw}){
 const [teamName,setTeamName]=useState('');
 if(!ev)return <p className="t2-empty">Event not found. <button className="t2-btn" onClick={()=>go('/participant')}>Back to events</button></p>;
 const open=ev.registrationState==='Open';
 return <section><button className="t2-btn ghost" onClick={()=>go('/participant')}>← All events</button>
 <div className="t2-grid one"><EventCard ev={ev} go={go}/></div>
 <div className="t2-card"><h2>Registration</h2>
 <p>Capacity {ev.capacity} entries · Occupied {ev.occupancy} · Vacancies {ev.vacancies} · Waiting queue {ev.queueSize} · Your remaining allowance {data.remainingAllowance}</p>
 {!open&&<p className="t2-alert warn">Registration is {ev.registrationState}. Entries and team membership changes are only allowed while registration is Open.</p>}
 {ev.format==='workshop'&&!ev.myEntry&&<button className="t2-btn primary" disabled={!open||busy} onClick={()=>act(()=>api('/api/task2/workshops/'+ev.id+'/entries',{method:'POST',body:'{}'}),ev.vacancies>0?'Workshop place requested.':'Added to the workshop waiting list.')}>{ev.vacancies>0?'Request workshop place':'Join waiting list'}</button>}
 {ev.format==='competition'&&!ev.myTeam&&<form className="t2-form" onSubmit={e=>{e.preventDefault();act(()=>api('/api/task2/teams',{method:'POST',body:JSON.stringify({eventId:ev.id,name:teamName})}),'Team created. Invite registered participants by email from My Teams.')}}><label>Team name<input required minLength="2" maxLength="60" value={teamName} onChange={e=>setTeamName(e.target.value)} placeholder="e.g. Code Falcons"/></label><button className="t2-btn primary" disabled={!open||busy}>Create team as captain</button></form>}
 {ev.myTeam&&<p>Your team <b>{ev.myTeam.name}</b> ({ev.myTeam.members.length}/4) is {ev.myTeam.registrationStatus}. <button className="t2-btn" onClick={()=>go('/participant/teams')}>Manage team</button></p>}
 {ev.myEntry&&<EntryCard entry={ev.myEntry} onWithdraw={withdraw} busy={busy}/>}
 </div></section>;
}
function TeamsView({data,user,act,busy,go}){
 const [emails,setEmails]=useState({});
 if(!data.myTeams.length)return <><h2>My Teams</h2><p className="t2-empty">You are not in a competition team yet. Create one from an open competition event.</p><button className="t2-btn" onClick={()=>go('/participant')}>Browse competitions</button></>;
 return <><h2>My Teams</h2><div className="t2-grid">{data.myTeams.map(team=>{const isCaptain=team.captainId===user.id;return <article className="t2-card" key={team.id}>
 <div className="t2-row"><Badge>{team.eventCode}</Badge><Status value={team.registrationStatus}/>{team.locked&&<Badge tone="warn">Roster locked</Badge>}</div>
 <h3>{team.name}</h3><p className="t2-muted">{team.eventTitle} · Captain {team.captain.name} · {team.members.length}/4 accepted members</p>
 <ul className="t2-list">{team.members.map(m=><li key={m.id}><b>{m.name}</b> · {m.email} · Division {m.division}{m.id===team.captainId?' · Captain':''}
 {isCaptain&&!team.locked&&m.id!==user.id&&<button className="t2-btn small" disabled={busy} onClick={()=>act(()=>api('/api/task2/teams/'+team.id+'/transfer-captain',{method:'POST',body:JSON.stringify({memberId:m.id})}),'Captaincy transferred.')}>Make captain</button>}</li>)}</ul>
 {team.pendingInvitations.length>0&&<><h4>Outstanding invitations</h4><ul className="t2-list">{team.pendingInvitations.map(i=><li key={i.id}>{i.recipient.name} · {i.recipient.email} <Status value={i.status}/>{isCaptain&&<button className="t2-btn small danger" disabled={busy} onClick={()=>act(()=>api('/api/task2/invitations/'+i.id+'/revoke',{method:'POST',body:'{}'}),'Invitation revoked.')}>Revoke</button>}</li>)}</ul></>}
 {isCaptain&&!team.locked&&<form className="t2-form" onSubmit={e=>{e.preventDefault();act(()=>api('/api/task2/teams/'+team.id+'/invitations',{method:'POST',body:JSON.stringify({email:emails[team.id]||''})}),'Invitation sent. It does not reserve a place.')}}><label>Invite registered participant by email<input type="email" required value={emails[team.id]||''} onChange={e=>setEmails({...emails,[team.id]:e.target.value})} placeholder="participant@example.com"/></label><button className="t2-btn" disabled={busy||team.members.length>=4}>Send invitation</button></form>}
 <div className="t2-actions">
 {isCaptain&&!team.locked&&<button className="t2-btn primary" disabled={busy||team.members.length<2} onClick={()=>act(()=>api('/api/task2/teams/'+team.id+'/entries',{method:'POST',body:'{}'}),'Team entry submitted with all accepted members.')}>Enter team ({team.members.length}/4)</button>}
 {!team.locked&&<button className="t2-btn danger" disabled={busy} onClick={()=>{if(window.confirm('Leave team '+team.name+'?'))act(()=>api('/api/task2/teams/'+team.id+'/leave',{method:'POST',body:'{}'}),'You left the team.')}}>Leave team</button>}
 </div>{team.members.length<2&&!team.locked&&<p className="t2-muted">Invite at least one more accepted member before entering (minimum team size 2).</p>}
 </article>})}</div></>;
}
function InvitationsView({data,act,busy}){
 const row=(i,received)=><article className="t2-card" key={i.id}><div className="t2-row"><Badge>{i.eventCode}</Badge><Status value={i.status}/></div><h3>{i.teamName}</h3><p className="t2-muted">{i.eventTitle}<br/>From {i.sender.name} ({i.sender.email})<br/>To {i.recipient.name} ({i.recipient.email})<br/>Sent {fmt(i.createdAt)}{i.outcomeAt&&<><br/>Outcome {fmt(i.outcomeAt)}</>}</p>
 {received&&i.status==='pending'&&<div className="t2-actions"><button className="t2-btn primary" disabled={busy} onClick={()=>act(()=>api('/api/task2/invitations/'+i.id+'/accept',{method:'POST',body:'{}'}),'Invitation accepted. Other pending invitations for this competition expired.')}>Accept</button><button className="t2-btn danger" disabled={busy} onClick={()=>act(()=>api('/api/task2/invitations/'+i.id+'/decline',{method:'POST',body:'{}'}),'Invitation declined.')}>Decline</button></div>}
 {!received&&i.status==='pending'&&<button className="t2-btn danger" disabled={busy} onClick={()=>act(()=>api('/api/task2/invitations/'+i.id+'/revoke',{method:'POST',body:'{}'}),'Invitation revoked.')}>Revoke</button>}</article>;
 return <><h2>Received Invitations</h2>{data.invitations.received.length?<div className="t2-grid">{data.invitations.received.map(i=>row(i,true))}</div>:<p className="t2-empty">No received invitations.</p>}<h2>Sent Invitations</h2>{data.invitations.sent.length?<div className="t2-grid">{data.invitations.sent.map(i=>row(i,false))}</div>:<p className="t2-empty">No sent invitations.</p>}</>;
}
function NotificationsView({notifications,act,busy}){
 return <><div className="t2-row spread"><h2>Notification Center</h2><button className="t2-btn" disabled={busy||!notifications.some(n=>!n.read)} onClick={()=>act(()=>api('/api/task2/notifications/read-all',{method:'POST',body:'{}'}),'All notifications marked as read.')}>Mark all read</button></div>
 {notifications.length?<div className="t2-stack">{notifications.map(n=><article className={'t2-card '+(n.read?'':'unread')} key={n.id}><div className="t2-row"><Badge>{n.eventCode||'Festival'}</Badge><Badge>{n.type.replaceAll('_',' ')}</Badge>{!n.read&&<Badge tone="warn">Unread</Badge>}</div><p>{n.message}</p><p className="t2-muted">{fmt(n.createdAt)}{n.entryId?' · Entry '+n.entryId:''}{n.reason?' · Reason: '+n.reason:''}</p>{!n.read&&<button className="t2-btn small" disabled={busy} onClick={()=>act(()=>api('/api/task2/notifications/'+n.id+'/read',{method:'POST',body:'{}'}),'Notification marked as read.')}>Mark read</button>}</article>)}</div>:<p className="t2-empty">No notifications yet.</p>}</>;
}
export function OrganizerTask2({user,path,go}){
 const {data,error,loading,reload}=useData(()=>api('/api/task2/organizer/overview'),[path]);
 const [success,setSuccess]=useState(''),[busy,setBusy]=useState(false),[actionError,setActionError]=useState(''),[reasons,setReasons]=useState({});
 const act=async(fn,msg)=>{setBusy(true);setActionError('');setSuccess('');try{await fn();setSuccess(msg);await reload()}catch(e){setActionError(e.message)}finally{setBusy(false)}};
 if(loading&&!data)return <Shell title="Organizer registrations"><p>Loading your events…</p></Shell>;
 if(!data)return <Shell title="Organizer registrations" error={error}><button className="t2-btn" onClick={reload}>Retry</button></Shell>;
 const withdraw=entry=>{const reason=(reasons[entry.id]||'').trim();if(!reason){setActionError('A reason is required when the event owner withdraws an entry.');return}if(window.confirm('Withdraw entry '+entry.id+'?'))act(()=>api('/api/task2/entries/'+entry.id+'/withdraw',{method:'POST',body:JSON.stringify({reason})}),'Entry withdrawn and waiting claims settled.')};
 return <Shell title="Organizer registrations" sub={'Only events owned by '+user.name+' are shown. Festival clock '+fmt(data.now)} error={actionError||error} success={success}>
 <nav className="t2-subnav"><button onClick={()=>go('/organizer')}>Organizer home</button><button className={path==='/organizer/registrations'?'active':''} onClick={()=>go('/organizer/registrations')}>Registrations & queues</button><button className={path==='/organizer/notifications'?'active':''} onClick={()=>go('/organizer/notifications')}>Notifications{data.unreadNotifications?' ('+data.unreadNotifications+')':''}</button></nav>
 {path==='/organizer/notifications'?<NotificationsView notifications={data.notifications} act={act} busy={busy}/>:
 data.events.length?data.events.map(ev=><section className="t2-card" key={ev.id}><div className="t2-row"><Badge>{ev.code}</Badge><Badge>{cap(ev.format)}</Badge><Status value={ev.registrationState}/></div><h2>{ev.title}</h2>
 <div className="t2-stats"><span>Capacity <b>{ev.capacity}</b></span><span>Occupancy <b>{ev.occupancy}</b></span><span>Vacancies <b>{ev.vacancies}</b></span><span>Queue size <b>{ev.queueSize}</b></span><span>Blocked claims <b>{ev.blockedClaims.length}</b></span></div>
 <h3>Ordered waiting queue</h3>{ev.queue.length?<div className="t2-stack">{ev.queue.map(e=><div key={e.id}><EntryCard entry={e}/><div className="t2-form inline"><label>Owner withdrawal reason<input value={reasons[e.id]||''} onChange={x=>setReasons({...reasons,[e.id]:x.target.value})} placeholder="Required reason"/></label><button className="t2-btn danger" disabled={busy} onClick={()=>withdraw(e)}>Withdraw as owner</button></div></div>)}</div>:<p className="t2-empty">No waiting claims.</p>}
 <h3>Confirmed roster</h3>{ev.confirmed.length?<div className="t2-stack">{ev.confirmed.map(e=><div key={e.id}><EntryCard entry={e}/><div className="t2-form inline"><label>Owner withdrawal reason<input value={reasons[e.id]||''} onChange={x=>setReasons({...reasons,[e.id]:x.target.value})} placeholder="Required reason"/></label><button className="t2-btn danger" disabled={busy} onClick={()=>withdraw(e)}>Withdraw as owner</button></div></div>)}</div>:<p className="t2-empty">No confirmed entries yet.</p>}
 {ev.teams.length>0&&<><h3>Teams</h3><ul className="t2-list">{ev.teams.map(t=><li key={t.id}><b>{t.name}</b> · Captain {t.captain.name} · {t.members.map(m=>m.name).join(', ')} · {t.registrationStatus}{t.locked?' · locked':''} · {t.pendingInvitations.length} outstanding invitation(s)</li>)}</ul></>}
 </section>):<p className="t2-empty">You do not own any events yet.</p>}
 </Shell>;
}
export function AdminTask2({user,go}){
 const {data,error,loading,reload}=useData(()=>api('/api/task2/admin/overview'),[]);
 if(loading&&!data)return <Shell title="Registration overview"><p>Loading…</p></Shell>;
 if(!data)return <Shell title="Registration overview" error={error}><button className="t2-btn" onClick={reload}>Retry</button></Shell>;
 return <Shell title="Registration overview" sub={'Admin view · Festival clock '+fmt(data.now)}><nav className="t2-subnav"><button onClick={()=>go('/admin')}>Admin home</button><button className="active">Registrations</button></nav><div className="t2-grid">{data.events.map(ev=><article className="t2-card" key={ev.id}><img className="t2-event-img" src={eventImg(ev)} alt={ev.title}/><div className="t2-row"><Badge>{ev.code}</Badge><Badge>{cap(ev.format)}</Badge><Status value={ev.registrationState}/></div><h3>{ev.title}</h3><div className="t2-stats"><span>Capacity <b>{ev.capacity}</b></span><span>Occupancy <b>{ev.occupancy}</b></span><span>Vacancies <b>{ev.vacancies}</b></span><span>Queue <b>{ev.queueSize}</b></span></div><p className="t2-muted">Owner {ev.organizerId} · {ev.confirmed.length} confirmed · {ev.blockedClaims.length} blocked claim(s)</p></article>)}</div></Shell>;
}
