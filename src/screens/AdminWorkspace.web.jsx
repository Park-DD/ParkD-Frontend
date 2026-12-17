import ParkingLoader from '../components/ParkingLoader';
import { useCallback, useEffect, useRef, useState } from 'react';
import { operationsRequest } from '../lib/parkingApi';
import AdminImports from './AdminImports';
import SignEditor, { SignMap } from './SignEditor.web';
import './AdminWorkspace.web.css';

const pages = {
  overview: 'Overview', reports: 'User reports', signs: 'Signs & map', imports: 'Data imports',
  history: 'Import history', users: 'Users', notifications: 'Notifications', health: 'System health',
  events: 'Activity log', settings: 'Settings',
};
const date = value => value ? new Date(value).toLocaleString() : 'No data yet';
const number = value => Number(value || 0).toLocaleString();
const summaries = ['overview','health','notifications','settings'];

function ImportMap({ samples }) {
  const [index, setIndex] = useState(0);
  const points = samples.map(row => ({
    id: row.source_row, latitude: Number(row.latitude), longitude: Number(row.longitude),
    street: row.street || row.description || row.sign_code,
  }));
  return <section aria-label="Sample sign locations">
    <SignMap rows={points} selected={points[index]} onSelect={row => setIndex(points.indexOf(row))} />
    <div className="ops-row">{points.map((row, i) =>
      <button key={row.id} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>Row {row.id}</button>
    )}</div>
    <p>{points[index].street}</p>
  </section>;
}

function Summary({ data, page, go, confirm }) {
  const stats = [
    ['Registered users',data.registered,'users'], ['Active today',data.daily], ['Active · 30 days',data.monthly],
    ['Open reports',data.open,'reports'], ['Cars',data.cars], ['Parked now',data.parked],
    ['Parking signs',data.signs,'signs'], ['Reminders sent',data.sent,'notifications'],
  ];
  if (page === 'settings') return <section className="ops-card ops-stack">
    <h2>Community reporting</h2><p>{data.reporting ? 'Drivers can report sign issues.' : 'New reports are paused.'} Existing reports remain available for review.</p>
    <button onClick={() => confirm('settings','PATCH',{ enabled: !data.reporting }, data.reporting ? 'Pause new reports' : 'Resume reports')}>
      {data.reporting ? 'Pause submissions' : 'Resume submissions'}</button>
    <p>Manage administrator access under Users. Email delivery and map credentials are configured on the server and in Expo.</p>
  </section>;
  if (page === 'notifications' || page === 'health') return <div className="ops-stack">
    <section className="ops-card">
      {(page === 'health' ? [
        ['API', 'Online · ' + Math.floor(data.uptime / 60) + ' min uptime'], ['PostgreSQL','Connected'],
        ['Web map loads · 30 days',number(data.loads)], ['Latest sign update',date(data.latest)], ['Latest active import',date(data.lastImport)],
      ] : [['Email configuration', data.email ? 'Configured' : 'Not configured'],
        ['Recorded deliveries',number(data.sent)], ['Failed attempts · 24 hours',number(data.failed)]]
      ).map(([k,v]) => <div className="ops-line" key={k}><span>{k}</span><strong>{v}</strong></div>)}
      <p>{page === 'health' ? 'Web map loads count app-reported map starts. See Mapbox for billable usage.' :
        'Deliveries count retained records. Multiple retries can count as separate failures.'}</p>
    </section>
    <section className="ops-card"><h2>Recent failures</h2>
      {data.errors.filter(e => page === 'health' || e.action === 'reminder.failed').map(e =>
        <div className="ops-line" key={e.id}><span>{e.action} · {e.target} × {e.details?.count}</span><small>{date(e.createdAt)}</small></div>)}
      {!data.errors.some(e => page === 'health' || e.action === 'reminder.failed') && <p>No matching failures in the latest events.</p>}
    </section></div>;
  const peak = Math.max(1, ...data.recent.map(row => +row.count));
  return <div className="ops-stack">
    <div className="ops-stats">{stats.map(([label,value,to]) => <div className="ops-card" key={label}>
      <small>{label}</small><strong>{value === null ? 'Unavailable' : number(value)}</strong>
      {to && <button aria-label={'Open ' + pages[to]} onClick={() => go(to)}>↗</button>}
    </div>)}</div>
    <div className="ops-grid">
      <section className="ops-card"><h2>Daily activity</h2><p>Unique authenticated visitors over 30 days · UTC</p>
        <div className="ops-chart">{Array.from({ length: 30 }, (_, i) => {
          const day = new Date(Date.parse(data.today) - (29-i)*86400000).toISOString().slice(0,10);
          const count = data.recent.find(r => r.day === day)?.count || 0;
          return <div key={day} title={day + ' · ' + count} aria-label={day + ' · ' + count}
            style={{ height: Math.max(2, count / peak * 100) + '%', background: +count ? '#2563eb' : '#dbe4ef' }} />;
        })}</div><div className="ops-row"><small>29 days ago</small><small>Today</small></div>
      </section>
      <section className="ops-card ops-stack"><h2>Review queue</h2>
        <p>{number(data.open)} open reports · {number(data.failed)} failed reminder attempts in the last 24 hours</p>
        <button className="primary" onClick={() => go('reports')}>Review reports</button>
        <button onClick={() => go('health')}>View system health</button>
        <small>Last sign update · {date(data.latest)}</small>
      </section>
    </div>
  </div>;
}

export default function AdminWorkspace({ getToken, onClose }) {
  const [page, setPage] = useState('overview');
  const [offset, setOffset] = useState(0);
  const [filters, setFilters] = useState({});
  const [search, setSearch] = useState('');
  const [selected, select] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, refresh] = useState(0);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const token = useRef(getToken);
  const dialog = useRef(null);

  useEffect(() => { token.current = getToken; }, [getToken]);

  useEffect(() => { if (pending) dialog.current?.showModal(); }, [pending]);

  const api = useCallback((path, method, body) => operationsRequest(() => token.current(), 'admin/' + path, method, body), []);

  // Several pages render different sections of the same overview response. Imports own
  // their upload and polling cycle and must skip this page loader.
  const summary = summaries.includes(page);

  useEffect(() => {
    if (page === 'imports') return;
    let live = true;
    const path = summary ? 'overview' : page + '?' + new URLSearchParams({ ...filters, offset });
    api(path).then(result => {
      if (live) setData(result);
    }).catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [api, page, offset, filters, revision, summary]);

  function reset() {
    setError('');
    setNotice('');
    select(null);
    setData(null);
    refresh(v => v + 1);
  }

  function go(next, criteria = {}) {
    reset();
    setPage(next);
    setSearch(criteria.q || '');
    setFilters(criteria);
    setOffset(0);
  }

  function confirm(path, method, payload, label) {
    setPending({ path, method, payload, label });
    setError('');
  }

  // Keep the intended change pending until the administrator supplies the audit reason.
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const reason = new FormData(e.currentTarget).get('reason').trim();
    if (!reason) { setError('Enter a reason for this change.'); return; }
    setBusy(true);
    try {
      await api(pending.path, pending.method, { ...pending.payload, reason });
      setPending(null);
      reset();
      setNotice('Change saved and recorded in the activity log.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const rows = Array.isArray(data) ? data : [];
  const pick = selected || rows[0];
  return <div className="ops">
    <nav aria-label="Administration"><div className="ops-brand">ParkD <small>ADMIN</small></div>
      {Object.entries(pages).map(([key, label]) => <button key={key} aria-current={page === key ? 'page' : undefined}
        onClick={() => { if (page !== key) go(key); }}>{label}</button>)}
      <button onClick={onClose}>← Back to map</button>
    </nav>
    <main key={page + offset}>
      <header><div><small>PARKD / OPERATIONS</small><h1>{pages[page]}</h1></div>
        {page !== 'imports' && <button onClick={reset}>Refresh</button>}</header>
      {page === 'imports' ? <div className="ops-import"><AdminImports PreviewMap={ImportMap} onBack={() => go('history')} backLabel="Import history" /></div> :
      <>
        {['signs','users'].includes(page) && <form className="ops-row" onSubmit={e => {
          e.preventDefault(); go(page, { q: search.trim(), ...(filters.flagged && { flagged: 'true' }) });
        }}><input type="search" aria-label="Search" placeholder={page === 'users' ? 'Name, email or username' : 'Street, borough, sign code or ID'}
          value={search} onChange={e => setSearch(e.target.value)} /><button className="primary">Search</button>
          {page === 'signs' && <button type="button" aria-pressed={!!filters.flagged}
            onClick={() => go(page, filters.flagged ? {} : { flagged: 'true' })}>Flagged</button>}
          <button type="button" onClick={() => go(page)}>Clear</button>
        </form>}
        {page === 'reports' && <div className="ops-row">{['open','approved','dismissed'].map(status =>
          <button key={status} aria-pressed={(filters.status || 'open') === status} onClick={() => go(page,{ status })}>{status}</button>)}</div>}
        {error && !pending && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!data && !error && <ParkingLoader label={`Loading ${pages[page].toLowerCase()}…`} />}
        {data && summary && <Summary data={data} page={page} go={go} confirm={confirm} />}
        {data && !summary && !rows.length && <section className="ops-card"><h2>No matching records</h2>
          <p>{page === 'signs' ? 'Clear your filters or import a sign dataset.' : 'There are no items in this view.'}</p></section>}
        {page === 'signs' && data && <div className="ops-grid signs">
          <div className="ops-card ops-list">{rows.map(row => <button key={row.id} aria-pressed={row.id === pick.id} onClick={() => select(row)}>
            <strong>{row.street}</strong><small>{[row.borough,row.signCode,row.flag].filter(Boolean).join(' · ')}</small>
            <span>{row.description}</span>
          </button>)}</div>
          {pick ? <SignEditor key={pick.id} sign={pick} rows={rows} select={select} save={confirm} busy={busy}
            area={bounds => go('signs',{ bounds })} /> : <SignMap rows={rows} onArea={bounds => go('signs',{ bounds })} />}
        </div>}
        {page === 'reports' && pick && <div className="ops-grid signs">
          <div className="ops-card ops-list">{rows.map(row => <button key={row.id} aria-pressed={row.id === pick.id} onClick={() => select(row)}>
            <strong>{row.category}</strong><span>{row.street || 'Map pin'}</span><small>{date(row.createdAt)}</small>
          </button>)}</div>
          <section className="ops-card ops-stack">
            <SignMap rows={rows} selected={pick} onSelect={select} />
            <h2>{pick.category}</h2><p>{pick.note}</p>
            <small>{pick.street} · {pick.latitude}, {pick.longitude}</small>
            {pick.signId && <button onClick={() => go('signs',{ q: pick.signId })}>Inspect sign</button>}
            {pick.status === 'open' ? <><small>Approval records your decision. Edit the sign separately to change public rules.</small>
              <div className="ops-row">{['approved','dismissed'].map(status => <button key={status} className={status === 'approved' ? 'primary' : ''}
                onClick={() => confirm('reports/' + pick.id,'PATCH',{ status },status === 'approved' ? 'Approve this report' : 'Dismiss this report')}>
                {status === 'approved' ? 'Approve' : 'Dismiss'}</button>)}</div></> : <p>{pick.resolution}</p>}
          </section>
        </div>}
        {['users','events','history'].includes(page) && rows.map(row => <section key={row.id} className="ops-card ops-line">
          {page === 'users' ? <>
            <div><h3>{row.name} {row.self && '· You'}</h3><p>{row.email}</p>
              <small>{row.admin ? 'Admin' : 'Member'} · {row.banned ? 'Suspended' : 'Active'} · {row.cars} cars · Joined {date(row.createdAt)}</small></div>
            {!row.self && <div className="ops-row">{(row.admin ? ['demote'] : row.banned ? ['restore'] : ['promote','suspend']).map(action =>
              <button key={action} onClick={() => confirm('users/' + row.id, 'PATCH',{ action }, action + ' ' + (row.email || row.id))}>
                {({ promote: 'Make admin', demote: 'Remove admin', suspend: 'Suspend', restore: 'Restore' })[action]}</button>)}</div>}
          </> : page === 'history' ? <>
            <div><h3>{number(row.count)} signs</h3><p>{date(row.createdAt)} · {row.actor}</p>
              <small>{row.rolledBackAt ? 'Rolled back ' + date(row.rolledBackAt) : 'Published'} · {row.id}</small></div>
            {!row.rolledBackAt && <button onClick={() => confirm('history/' + row.id + '/rollback','POST',{},'Roll back ' + number(row.count) + ' signs from ' + date(row.createdAt))}>Roll back</button>}
          </> : <div><h3>{row.action}</h3><p>{row.reason || row.target}</p><small>{date(row.createdAt)} · {row.actor} · {row.target}</small>
            {row.details && <details><summary>Details</summary><pre>{JSON.stringify(row.details,null,2)}</pre></details>}</div>}
        </section>)}
        {data && !summary && (offset > 0 || rows.length === 30) && <div className="ops-row">
          <button disabled={!offset} onClick={() => { reset(); setOffset(offset-30); }}>Previous</button>
          <small>Page {offset/30+1}</small><button disabled={rows.length < 30} onClick={() => { reset(); setOffset(offset+30); }}>Next</button></div>}
      </>}
    </main>
    {pending && <dialog ref={dialog} onCancel={e => { e.preventDefault(); if (!busy) { setPending(null); setError(''); } }}>
      <form className="ops-stack" onSubmit={submit}><h2>{pending.label}?</h2>
        {pending.path.startsWith('history/') && <p>Restores previous rows and removes new signs. Only the latest active import is eligible. Subsequent edits and linked new signs block rollback.</p>}
        <label>Reason for the activity log<textarea name="reason" required maxLength={300} rows={3} /></label>
        {error && <p role="alert">{error}</p>}
        <div className="ops-row"><button type="button" disabled={busy} onClick={() => { setPending(null); setError(''); }}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Confirm'}</button></div>
      </form></dialog>}
  </div>;
}
