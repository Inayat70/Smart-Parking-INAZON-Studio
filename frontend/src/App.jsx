import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity, CarFront, CircleHelp, Command, LayoutDashboard, Search, Settings,
  ShieldCheck, CircleParking, Bike, ArrowUpRight, ArrowDownRight, Plus,
  MoreHorizontal, Clock3, Wallet, ParkingSquare, X, Check, RefreshCw,
  ChevronDown, Menu, LogOut, Filter, CalendarDays, Gauge, Phone, Mail, Minus
} from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '/api';
const SESSION_KEY = 'parkly-token';
const SUPPORT = {phone:'03000281775', email:'inayatsoomro695@gmail.com'};
async function api(path, options={}) {
  const token = sessionStorage.getItem(SESSION_KEY);
  const headers = {'Content-Type':'application/json', ...(token?{Authorization:`Bearer ${token}`}:{})};
  const r = await fetch(API + path, {...options, headers});
  const data = await r.json().catch(()=>({error:'Cannot reach the server. Make sure the backend is running.'}));
  if (r.status === 401 && path !== '/login') window.dispatchEvent(new Event('parkly-signed-out'));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
}
const money = n => `Rs. ${Number(n||0).toLocaleString('en-PK',{maximumFractionDigits:0})}`;
const shortDate = value => value ? new Date(value.replace(' ','T')).toLocaleString([], {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '—';

function App(){
  const [signedIn,setSignedIn]=useState(()=>!!sessionStorage.getItem(SESSION_KEY));
  useEffect(()=>{
    const out=()=>{sessionStorage.removeItem(SESSION_KEY);setSignedIn(false)};
    window.addEventListener('parkly-signed-out',out);
    return()=>window.removeEventListener('parkly-signed-out',out);
  },[]);
  async function logout(){
    try{await api('/logout',{method:'POST'})}catch{}
    window.dispatchEvent(new Event('parkly-signed-out'));
  }
  return signedIn?<Dashboard onLogout={logout}/>:<Login onLogin={token=>{sessionStorage.setItem(SESSION_KEY,token);setSignedIn(true)}}/>;
}

function Login({onLogin}){
  const [username,setUsername]=useState(''), [password,setPassword]=useState('');
  const [error,setError]=useState(''), [busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try{const d=await api('/login',{method:'POST',body:JSON.stringify({username,password})});onLogin(d.token)}
    catch(err){setError(err instanceof TypeError?'Cannot reach the server. Make sure the backend is running.':err.message);setBusy(false)}
  }
  return <div className="login-screen"><form className="modal login-card" onSubmit={submit}>
    <div className="brand"><div className="brand-mark"><Command size={23}/></div><span>parkly<span className="brand-dot">.</span></span></div>
    <h2>Log in</h2>
    <label htmlFor="username">Username</label><input id="username" autoFocus autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)}/>
    <label htmlFor="password">Password</label><input id="password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <button className="primary-btn full" disabled={busy||!username.trim()||!password}>{busy?'Logging in…':'Log in'}</button>
  </form></div>
}

function Dashboard({onLogout}){
  const [data,setData]=useState(null), [page,setPage]=useState('Overview');
  const [history,setHistory]=useState([]), [query,setQuery]=useState('');
  const [searchResults,setSearchResults]=useState(null), [modal,setModal]=useState('');
  const [reg,setReg]=useState(''), [type,setType]=useState('Car');
  const [busy,setBusy]=useState(false), [toast,setToast]=useState('');
  const [mobileNav,setMobileNav]=useState(false), [filter,setFilter]=useState('All');
  const [bill,setBill]=useState(null);

  async function refresh(){
    try { const d=await api('/dashboard'); setData(d); }
    catch(e){ setToast('Backend is offline. Start the C++ server first.'); }
  }
  async function loadHistory(){ try{setHistory(await api('/history'));}catch{} }
  useEffect(()=>{refresh();loadHistory();const t=setInterval(refresh,5000);return()=>clearInterval(t)},[]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3200);return()=>clearTimeout(t)}},[toast]);

  async function enter(e){
    e.preventDefault(); if(!reg.trim())return;
    setBusy(true);
    try{const d=await api('/entry',{method:'POST',body:JSON.stringify({registration:reg.trim().toUpperCase(),type})});
      setToast(`${d.record.registration} assigned to slot ${d.record.slot}`);setReg('');setModal('');await refresh();}
    catch(e){setToast(e.message)} finally{setBusy(false)}
  }
  async function exitVehicle(registration){
    setBusy(true);
    try{const d=await api('/exit',{method:'POST',body:JSON.stringify({registration})});
      setBill(d.bill);setModal('bill');await refresh();await loadHistory();}
    catch(e){setToast(e.message)}finally{setBusy(false)}
  }
  async function search(){
    if(!query.trim()){setSearchResults(null);return}
    try{setSearchResults(await api('/search?registration='+encodeURIComponent(query.trim())));setPage('Search')}
    catch(e){setToast(e.message)}
  }
  const filteredHistory=useMemo(()=>history.filter(x=>filter==='All'||x.type===filter),[history,filter]);
  const occupiedPct=data?Math.round(data.occupied/data.totalSlots*100):0;

  const nav=[['Overview',LayoutDashboard],['Parking slots',CircleParking],['Vehicles',CarFront],['Transactions',Wallet]];
  const activeVehicles=data?.active||[];
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'open':''}`}>
      <div className="brand"><div className="brand-mark"><Command size={23}/></div><span>parkly<span className="brand-dot">.</span></span><button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="workspace"><span className="workspace-icon"><CircleParking size={17}/></span><div><b>NU Tech Parking</b><small>Management workspace</small></div><ChevronDown size={15}/></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(([name,Icon])=><button key={name} className={`nav-item ${page===name?'active':''}`} onClick={()=>{setPage(name);setMobileNav(false)}}><Icon size={18}/>{name}{name==='Vehicles'&&data?.activeVehicles>0&&<span className="nav-count">{data.activeVehicles}</span>}</button>)}</nav>
      <div className="nav-label tools-label">PREFERENCES</div>
      <button className={`nav-item ${page==='Settings'?'active':''}`} onClick={()=>{setPage('Settings');setMobileNav(false)}}><Settings size={18}/>Settings</button>
      <button className="nav-item" onClick={()=>{setModal('help');setMobileNav(false)}}><CircleHelp size={18}/>Help & support</button>
      <div className="sidebar-bottom"><div className="status-line"><span className="pulse"></span><span>System operational</span><span className="status-right">LIVE</span></div><div className="profile"><div className="avatar">IN</div><div><b>INAZON</b><small>Administrator</small></div><button className="logout-icon" title="Log out" aria-label="Log out" onClick={onLogout}><LogOut size={16}/></button></div></div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button>
        <div className="crumb"><span>Workspace</span><b>/</b><strong>{page}</strong></div>
        <div className="top-actions"><form className="quick-search" onSubmit={e=>{e.preventDefault();search()}}><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search registration…" aria-label="Search registration number"/></form><div className="system-chip"><span className="pulse"></span> C++ backend connected</div><button className="icon-button" title="Refresh" onClick={()=>{refresh();loadHistory()}}><RefreshCw size={17}/></button><div className="user-mini"><div className="avatar">IN</div><div><b>INAZON</b><small>Parking operator</small></div></div></div>
      </header>

      <div className="content">
        <section className="page-heading"><div><div className="eyebrow">PARKING OPERATIONS / DEC 2026</div><h1>{page==='Overview'?'Parking overview':page}</h1><p>{page==='Overview'?'A clear view of your parking facility, activity and revenue.':page==='Parking slots'?'Monitor every parking bay and its current availability.':page==='Vehicles'?'Manage vehicles currently checked into the facility.':page==='Settings'?'Change parking capacity and manage your session.':page==='Search'?'Vehicle records matching your search.':'Review completed parking sessions and collected fees.'}</p></div>
          <div className="heading-actions"><button className="secondary-btn" onClick={()=>{refresh();loadHistory()}}><RefreshCw size={15}/> Refresh</button><button className="primary-btn" onClick={()=>{setModal('entry');setReg('')}}><Plus size={17}/> Register vehicle</button></div>
        </section>

        {!data ? <div className="connection-card"><div className="connection-icon"><Activity/></div><h2>Connecting to parking server</h2><p>Start the C++ backend, then this dashboard will load your parking data.</p><code>http://localhost:8080</code><button className="primary-btn" onClick={refresh}>Try again</button></div> : <>
        {page==='Overview'&&<Overview data={data} occupiedPct={occupiedPct} active={activeVehicles} history={history} onEntry={()=>setModal('entry')} onExit={exitVehicle} onPage={setPage}/>}
        {page==='Parking slots'&&<Slots data={data}/>}
        {page==='Vehicles'&&<Vehicles active={activeVehicles} onExit={exitVehicle} onEntry={()=>setModal('entry')}/>}
        {page==='Transactions'&&<Transactions history={filteredHistory} filter={filter} setFilter={setFilter}/>}
        {page==='Settings'&&<SettingsPage data={data} onSaved={async n=>{await refresh();setToast(`Parking now has ${n} slots`)}} onError={setToast} onLogout={onLogout}/>}
        {page==='Search'&&<div className="panel search-panel"><div className="panel-title"><div><h3>Search results</h3><p>Matching current and previous vehicle records</p></div></div>{searchResults?.length?searchResults.map((r,i)=><div className="search-row" key={i}><div className="vehicle-icon"><CarFront/></div><div className="search-main"><b>{r.registration}</b><small>{r.type} · Slot {r.slot}</small></div><span className={`state-pill ${r.state==='Parked'?'green':'muted'}`}>{r.state}</span><span className="search-date">{r.entry}</span></div>):<div className="empty-state">No matching records found.</div>}</div>}
        </>}
        <footer><span>© 2026 Parkly · Smart Parking Management System</span><span>Built with C++ · React · Vite</span></footer>
      </div>
    </main>

    {modal==='entry'&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal('')}><form className="modal" onSubmit={enter}><div className="modal-head"><div><div className="eyebrow">NEW PARKING SESSION</div><h2>Register vehicle</h2></div><button type="button" className="icon-button" onClick={()=>setModal('')}><X/></button></div><label>Registration number</label><input autoFocus value={reg} onChange={e=>setReg(e.target.value)} placeholder="e.g. ABC-123" maxLength="20"/><label>Vehicle category</label><div className="type-select"><button type="button" className={type==='Car'?'selected':''} onClick={()=>setType('Car')}><CarFront/>Car <small>Rs. 100 / hour</small></button><button type="button" className={type==='Motorcycle'?'selected':''} onClick={()=>setType('Motorcycle')}><Bike/>Motorcycle <small>Rs. 50 / hour</small></button></div><div className="modal-note"><ShieldCheck size={17}/> The system will automatically assign the first available slot.</div><div className="modal-actions"><button type="button" className="secondary-btn" onClick={()=>setModal('')}>Cancel</button><button className="primary-btn" disabled={busy||!reg.trim()}>{busy?'Registering…':'Confirm entry'} <ArrowUpRight size={16}/></button></div></form></div>}
    {modal==='help'&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal('')}><div className="modal" role="dialog" aria-modal="true" aria-label="Help and support"><div className="modal-head"><h2>Help & support</h2><button type="button" className="icon-button" aria-label="Close" onClick={()=>setModal('')}><X/></button></div><a className="contact-row" href={`tel:${SUPPORT.phone}`}><Phone size={18}/><span><small>Phone</small><b>{SUPPORT.phone}</b></span></a><a className="contact-row" href={`mailto:${SUPPORT.email}`}><Mail size={18}/><span><small>Email</small><b>{SUPPORT.email}</b></span></a></div></div>}
    {modal==='bill'&&bill&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal('')}><div className="modal bill-modal"><div className="bill-success"><div><Check/></div><span>PAYMENT RECORDED</span></div><h2>Parking receipt</h2><p className="bill-reg">{bill.registration}</p><div className="bill-lines"><span>Vehicle type<b>{bill.type}</b></span><span>Parking slot<b>#{bill.slot}</b></span><span>Duration<b>{bill.hours} hour(s)</b></span><span>Hourly rate<b>{money(bill.hourlyRate)}</b></span><span>Entry<b>{bill.entry}</b></span><span>Exit<b>{bill.exit}</b></span></div><div className="bill-total"><span>Total collected</span><b>{money(bill.fee)}</b></div><button className="primary-btn full" onClick={()=>setModal('')}>Done</button></div></div>}
    {toast&&<div className="toast"><Check size={16}/>{toast}<button onClick={()=>setToast('')}><X size={14}/></button></div>}
  </div>
}

function Overview({data,occupiedPct,active,history,onEntry,onExit,onPage}){
 const bars=[22,34,29,48,41,56,44,62,51,74,59,82,66,90,70,96];
 const feed=[
  ...active.slice(0,4).map(v=>({key:`active-${v.registration}`,title:`${v.registration} checked in`,detail:`${v.type} · Parking slot ${v.slot}`,time:shortDate(v.entry),kind:'entry'})),
  ...history.slice(0,5).map((v,i)=>({key:`paid-${i}-${v.registration}`,title:`Payment completed`,detail:`${v.registration} · ${money(v.fee)} collected`,time:shortDate(v.exit),kind:'payment'}))
 ].slice(0,7);
 return <div className="overview-layout">
 <div className="overview-main">
  <section className="welcome-card">
   <div><div className="welcome-kicker">YOUR PARKING CONTROL CENTER</div><h2>Good to see you, INAZON <span>✦</span></h2><p>Everything happening at your parking facility, in one place.</p></div>
   <div className="welcome-orbit"><div className="orbit-ring"></div><div className="orbit-core"><ParkingSquare size={28}/></div><i></i><b></b></div>
  </section>
  <div className="stats-grid">
   <Stat label="TOTAL PARKING SLOTS" value={data.totalSlots} note="Facility capacity" icon={ParkingSquare} tone="lime" trend="ADJUSTABLE"/>
   <Stat label="AVAILABLE SLOTS" value={data.available} note="Ready for incoming vehicles" icon={ArrowUpRight} tone="lime" trend={`${100-occupiedPct}% FREE`}/>
   <Stat label="OCCUPIED SLOTS" value={data.occupied} note="Currently in use" icon={CarFront} tone="orange" trend={`${occupiedPct}% OCCUPIED`}/>
   <Stat label="TOTAL COLLECTION" value={money(data.revenue)} note={`${data.historyCount} completed sessions`} icon={Wallet} tone="white" trend="LIFETIME"/>
  </div>
  <div className="dashboard-grid">
   <section className="panel occupancy-panel"><div className="panel-title"><div><h3>Parking occupancy</h3><p>Live facility capacity</p></div><button className="dots"><MoreHorizontal/></button></div><div className="occupancy-content"><div className="donut" style={{'--progress':`${occupiedPct}%`}}><div><strong>{occupiedPct}%</strong><small>OCCUPIED</small></div></div><div className="occupancy-details"><div><span className="legend-dot lime"></span><div><b>{data.available} spaces</b><small>Available for parking</small></div><strong>{Math.round(100-occupiedPct)}%</strong></div><div><span className="legend-dot orange"></span><div><b>{data.occupied} spaces</b><small>Currently occupied</small></div><strong>{occupiedPct}%</strong></div><div className="capacity-line"><span>Facility capacity</span><b>{data.occupied} / {data.totalSlots}</b></div><div className="progress"><i style={{width:`${occupiedPct}%`}}/></div></div></div><div className="panel-foot"><span><span className="pulse"></span> Updated automatically every 5 seconds</span><button onClick={()=>onPage('Parking slots')}>View all slots <ArrowUpRight size={14}/></button></div></section>
   <section className="panel activity-panel"><div className="panel-title"><div><h3>Parking activity</h3><p>Recent completed sessions</p></div><button className="dots"><MoreHorizontal/></button></div><div className="activity-chart"><div className="chart-y"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div className="chart-area"><div className="chart-gridlines"><i/><i/><i/><i/><i/></div><div className="bars">{bars.map((b,i)=><div className="bar-wrap" key={i}><i style={{height:`${b}%`}} className={i%4===1?'orange-bar':''}/></div>)}</div><div className="chart-x"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>Now</span></div></div></div><div className="chart-caption"><span><i className="legend-dot lime"/>Illustrative activity scale</span><span>Live occupancy: {data.occupied} vehicles</span></div></section>
   <section className="panel slots-panel"><div className="panel-title"><div><h3>Parking slots</h3><p>Live status of each bay</p></div><button className="text-link" onClick={()=>onPage('Parking slots')}>See all <ArrowUpRight size={14}/></button></div><div className="mini-slots">{data.slots.map(s=><div key={s.id} className={`mini-slot ${s.status}`}><span>{String(s.id).padStart(2,'0')}</span><i>{s.status==='occupied'?<CarFront size={17}/>:<Check size={15}/>}</i></div>)}</div><div className="slot-legend"><span><i className="legend-dot lime"/>Available</span><span><i className="legend-dot orange"/>Occupied</span></div></section>
   <section className="panel live-panel"><div className="panel-title"><div><h3>Currently parked</h3><p>Active vehicle records</p></div><span className="count-badge">{active.length} ACTIVE</span></div>{active.length?active.slice(0,4).map(v=><div className="vehicle-row" key={v.registration}><div className="vehicle-icon">{v.type==='Car'?<CarFront/>:<Bike/>}</div><div className="vehicle-main"><b>{v.registration}</b><small>{v.type} · Slot {v.slot}</small></div><div className="vehicle-time"><b>{shortDate(v.entry)}</b><small>Entry time</small></div></div>):<div className="empty-state">No vehicles are currently parked.</div>}<button className="panel-action" onClick={onEntry}><Plus size={15}/> Register a vehicle</button></section>
  </div>
  <section className="panel recent-panel"><div className="panel-title"><div><h3>Recent transactions</h3><p>Latest completed parking and payment records</p></div><button className="text-link" onClick={()=>onPage('Transactions')}>All transactions <ArrowUpRight size={14}/></button></div><HistoryTable rows={history.slice(0,5)}/></section>
 </div>
 <aside className="activity-rail">
  <div className="rail-heading"><div><span className="welcome-kicker">LIVE FEED</span><h3>Activity</h3></div><span className="live-indicator"><i/> LIVE</span></div>
  <div className="rail-profile"><div className="rail-avatar">IN</div><div><b>INAZON</b><small>Parking administrator</small></div><span className="profile-status">●</span></div>
  <div className="rail-section-title">RECENT UPDATES</div>
  {feed.length?feed.map((item,i)=><div className="feed-item" key={item.key}><div className={`feed-icon ${item.kind}`}>{item.kind==='entry'?<CarFront size={15}/>:<Wallet size={15}/>}</div><div className="feed-copy"><b>{item.title}</b><p>{item.detail}</p><small>{item.time}</small></div></div>):<div className="rail-empty"><div className="rail-empty-icon"><Activity size={20}/></div><b>All quiet for now</b><p>New vehicle entries and completed payments will appear here.</p></div>}
  <div className="rail-tip"><span>✦ QUICK ACTION</span><b>Need to register a vehicle?</b><p>Assign an available bay and start a new parking session.</p><button onClick={onEntry}><Plus size={14}/> Register vehicle</button></div>
  <div className="rail-footer"><span className="pulse"/> Your parking service is connected</div>
 </aside>
 </div>
}

function Stat({label,value,note,icon:Icon,tone,trend}){return <div className="stat-card"><div className="stat-top"><span>{label}</span><div className={`stat-icon ${tone}`}><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-bottom"><span>{note}</span><b className={tone}>{trend}</b></div></div>}
function Slots({data}){return <section className="panel full-panel"><div className="panel-title"><div><h3>All parking bays</h3><p>{data.available} available out of {data.totalSlots} total slots</p></div><div className="slot-legend"><span><i className="legend-dot lime"/>Available</span><span><i className="legend-dot orange"/>Occupied</span></div></div><div className="slot-grid">{data.slots.map(s=><div className={`slot-card ${s.status}`} key={s.id}><div className="slot-card-top"><span>SPACE</span><b>{String(s.id).padStart(2,'0')}</b></div><div className="slot-card-icon">{s.status==='occupied'?<CarFront size={30}/>:<ParkingSquare size={30}/>}</div><strong>{s.status==='occupied'?'Occupied':'Available'}</strong><small>{s.status==='occupied'?'Vehicle currently parked':'Ready for a vehicle'}</small></div>)}</div></section>}
function SettingsPage({data,onSaved,onError,onLogout}){
 const [slots,setSlots]=useState(String(data.totalSlots)), [busy,setBusy]=useState(false);
 const n=Number(slots), valid=Number.isInteger(n)&&n>=1&&n<=200;
 const step=d=>setSlots(String(Math.min(200,Math.max(1,(n||0)+d))));
 async function save(e){
  e.preventDefault();if(!valid)return;setBusy(true);
  try{await api('/settings',{method:'POST',body:JSON.stringify({totalSlots:n})});await onSaved(n)}
  catch(err){onError(err.message)}finally{setBusy(false)}
 }
 return <div className="settings-grid">
  <form className="panel settings-panel" onSubmit={save}>
   <div className="panel-title"><div><h3>Parking slots</h3><p>You have {data.totalSlots} slots, {data.occupied} occupied</p></div></div>
   <label htmlFor="slot-total">Total slots (1 to 200)</label>
   <div className="stepper"><button type="button" className="secondary-btn" aria-label="Remove one slot" onClick={()=>step(-1)}><Minus size={15}/></button><input id="slot-total" type="number" min="1" max="200" value={slots} onChange={e=>setSlots(e.target.value)}/><button type="button" className="secondary-btn" aria-label="Add one slot" onClick={()=>step(1)}><Plus size={15}/></button></div>
   <button className="primary-btn" disabled={busy||!valid||n===data.totalSlots}>{busy?'Saving…':'Save slots'}</button>
  </form>
  <section className="panel settings-panel">
   <div className="panel-title"><div><h3>Account</h3><p>Signed in as INAZON</p></div></div>
   <button type="button" className="secondary-btn" onClick={onLogout}><LogOut size={15}/> Log out</button>
  </section>
 </div>
}
function Vehicles({active,onExit,onEntry}){return <section className="panel full-panel"><div className="panel-title"><div><h3>Active parking sessions</h3><p>Vehicles currently inside the parking facility</p></div><button className="primary-btn" onClick={onEntry}><Plus size={16}/> Register vehicle</button></div>{active.length?<div className="table-wrap"><table><thead><tr><th>VEHICLE</th><th>TYPE</th><th>ASSIGNED SLOT</th><th>ENTRY TIME</th><th>RATE / HOUR</th><th>ACTION</th></tr></thead><tbody>{active.map(v=><tr key={v.registration}><td><b>{v.registration}</b></td><td>{v.type}</td><td><span className="slot-tag">#{v.slot}</span></td><td>{v.entry}</td><td>{money(v.type==='Car'?100:50)}</td><td><button className="exit-btn" onClick={()=>onExit(v.registration)}><LogOut size={14}/> Check out</button></td></tr>)}</tbody></table></div>:<div className="empty-state large">No active vehicles. Register a vehicle to start a parking session.</div>}</section>}
function Transactions({history,filter,setFilter}){return <section className="panel full-panel"><div className="panel-title"><div><h3>Payment history</h3><p>Completed parking sessions and fee collection</p></div><div className="filter-select"><Filter size={15}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Car</option><option>Motorcycle</option></select></div></div><HistoryTable rows={history}/></section>}
function HistoryTable({rows}){return rows.length?<div className="table-wrap"><table><thead><tr><th>REGISTRATION</th><th>VEHICLE</th><th>SLOT</th><th>ENTRY</th><th>EXIT</th><th>DURATION</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}><td><b>{r.registration}</b></td><td>{r.type}</td><td>#{r.slot}</td><td>{r.entry}</td><td>{r.exit}</td><td>{r.hours} hr</td><td><b>{money(r.fee)}</b></td><td><span className="state-pill green">Paid</span></td></tr>)}</tbody></table></div>:<div className="empty-state">No completed transactions yet.</div>}
export default App;
