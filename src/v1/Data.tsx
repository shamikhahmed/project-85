import { format } from 'date-fns';
import { parseLocalDate } from '../lib/dates';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import * as repo from '../data/repository';
import { cleanUrl, fetchCloudBackup, lastCloudBackup, cloudStatus, cloudSync, connectUrl, disconnect, hasSyncKey, lastCloudSync, setSyncKey, type CloudStatus, loadHistory } from '../health/cloudSync';
import { downloadFile, markBackedUp } from '../lib/backupReminder';
import { maybeRunAutoHealthSync } from '../health/autoSync';
import { useAppStore } from '../store/useAppStore';
import { useOverview } from './quick';
import { ago, Head, Icon } from './parts';
import { BringIn } from './BringIn';

const METRIC: Record<string, string> = {
  steps: 'Steps', sleep: 'Sleep', heart_rate: 'Heart rate', resting_heart_rate: 'Resting heart rate', hrv: 'Heart rate variability', vo2_max: 'Cardio fitness', workout: 'Workouts', weight: 'Weight', body_fat: 'Body fat', active_energy: 'Active calories', distance: 'Distance', respiratory_rate: 'Breathing rate', spo2: 'Blood oxygen',
};
const native = Capacitor.isNativePlatform();

export function YourData() {
  const settings = useAppStore((s) => s.settings);
  const refreshSettings = useAppStore((s) => s.refreshSettings);
  const refreshDay = useAppStore((s) => s.refreshDay);
  const setToast = useAppStore((s) => s.setToast);
  const o = useOverview((s) => s.data);
  const load = useOverview((s) => s.load);
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<CloudStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const ready = !!settings?.syncUrl && hasSyncKey();

  const look = useCallback(async () => {
    try {
      setStatus(await cloudStatus());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The sync server did not answer.');
    }
  }, []);
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => void look(), 0);
    return () => window.clearTimeout(t);
  }, [ready, look]);
  const back = params.get('connected');
  useEffect(() => {
    if (!back) return;
    setToast(back === 'google' ? 'Google Health is linked. The first readings are on their way.' : 'Strava is linked.');
    setParams({}, { replace: true });
  }, [back, setParams, setToast]);

  if (!settings) return null;
  const sync = async () => {
    setBusy(true);
    setError(null);
    try {
      if (native) await maybeRunAutoHealthSync({ force: true });
      if (ready) {
        await cloudSync({ force: true });
        await loadHistory();
        await look();
      }
      await refreshDay();
      await load();
      setToast('Up to date');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sync.');
    } finally {
      setBusy(false);
    }
  };
  const link = async (source: 'google' | 'strava') => {
    setBusy(true);
    try {
      window.location.href = await connectUrl(source);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the sign-in.');
      setBusy(false);
    }
  };
  const saveServer = async () => {
    const u = cleanUrl(url);
    if (!u) return setError('That address does not look right. It ends in workers.dev.');
    if (key.trim().length < 24) return setError('The key has at least 24 characters.');
    setBusy(true);
    setSyncKey(key);
    await repo.updateSettings({ syncUrl: u });
    try {
      setStatus(await cloudStatus());
      setError(null);
      setKey('');
      setToast('Server linked');
    } catch (e) {
      setSyncKey(null);
      setError(e instanceof Error ? e.message : 'The sync server did not answer.');
    }
    await refreshSettings();
    setBusy(false);
  };
  const row = (name: string, what: string, s: CloudStatus['google'] | undefined, source: 'google' | 'strava' | null) => (
    <li key={name}>
      <span>
        <b>{name}</b>
        <span className="v-sub" style={{ textAlign: 'left' }}>
          {s?.lastError ? s.lastError : s?.newestReadingAt ? `Newest reading ${ago(s.newestReadingAt)}` : s?.connected ? 'Linked. Nothing has arrived yet.' : what}
        </span>
      </span>
      {source && ready && (s?.connected ? (
        <button type="button" className="v-btn" disabled={busy} onClick={() => void disconnect(source).then(look).catch(() => setError('Could not unlink it. Try again.'))}>Unlink</button>
      ) : (
        <button type="button" className="v-btn main" disabled={busy || !status} onClick={() => void link(source)}>Link</button>
      ))}
      {s?.newestReadingAt && !source && <span style={{ color: 'var(--accent)' }}><Icon n="check" /></span>}
    </li>
  );
  const backup = async () => {
    const b = await repo.createBackup();
    downloadFile(`project85-backup-${b.exportedAt.slice(0, 10)}.json`, JSON.stringify(b, null, 2), 'application/json');
    markBackedUp();
    setToast('Backup saved');
  };
  const last = lastCloudSync();

  return (
    <div className="v-page v-rise">
      <Head title="Your data" back="/more" right={(ready || native) && <button type="button" className="v-btn" disabled={busy} onClick={() => void sync()}>{busy ? 'Working' : 'Sync now'}</button>} />
      {error && <p className="v-note warn" role="alert">{error}</p>}
      {ready || native ? (
        <div className="v-card">
          <h2>Sources</h2>
          {last && <p className="v-sub">Last sync {ago(last)}</p>}
          {status?.history && <p className="v-sub">{status.history.problem ? `Older readings stopped: ${status.history.problem}` : status.history.first ? `${status.history.done ? 'All readings' : 'Readings so far'} back to ${format(parseLocalDate(status.history.first), 'd MMM yyyy')}${status.history.done ? '' : '. Still going further back'}` : status.history.done ? 'No older readings found' : 'Looking for older readings'}</p>}
          <ul className="v-list">
            {row('Google Health', 'Your Fitbit Air: sleep, heart, steps, workouts', status?.google, 'google')}
            {status?.strava.available !== false && row('Strava', 'Runs and rides', status?.strava, 'strava')}
            {row('Apple Health', native ? 'Read by this app' : 'Sent by an iPhone Shortcut', status?.apple, null)}
          </ul>
        </div>
      ) : (
        <div className="v-card"><h2>Nothing is linked yet</h2><p className="v-sub">One command on your Mac puts your private server online and links your Fitbit Air. Then paste its address and key below, once.</p></div>
      )}
      {!!o?.newest.length && (
        <div className="v-card">
          <h2>What is coming in</h2>
          <ul className="v-list">{o.newest.filter((n) => METRIC[n.metric]).map((n) => <li key={n.metric}><b>{METRIC[n.metric]}</b><span className="v-sub">{n.source}<br />{ago(n.at)}</span></li>)}</ul>
        </div>
      )}
      <details className="v-fold v-card">
        <summary>How doubles are handled</summary>
        <ul className="v-list">
          <li><span><b>Steps</b><span className="v-sub" style={{ textAlign: 'left' }}>One source for each hour, best first. They are never added together.</span></span></li>
          <li><span><b>Workouts</b><span className="v-sub" style={{ textAlign: 'left' }}>Same time on the clock means one workout, even if three apps saw it. It keeps the best details from each.</span></span></li>
          <li><span><b>Sleep</b><span className="v-sub" style={{ textAlign: 'left' }}>One source for each night.</span></span></li>
          <li><span><b>What you type</b><span className="v-sub" style={{ textAlign: 'left' }}>Always wins.</span></span></li>
          <li><span><b>Order</b><span className="v-sub" style={{ textAlign: 'left' }}>You, Fitbit Air, watch, strap, other apps, phone.</span></span></li>
        </ul>
      </details>
      <details className="v-fold v-card" open={!ready && !native}>
        <summary>{ready ? 'Sync server' : 'Link your sync server'}</summary>
        {ready ? (
          <>
            <p className="v-sub">{settings.syncUrl}</p>
            <button type="button" className="v-btn quiet" onClick={async () => { setSyncKey(null); setStatus(null); await refreshSettings(); setToast('This phone is unlinked. Your logs stay.'); }}>Unlink this phone</button>
          </>
        ) : (
          <form style={{ display: 'grid', gap: 12, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void saveServer(); }}>
            <label className="v-field">Server address<input inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="p85-sync.yourname.workers.dev" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
            <label className="v-field">Your key<input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>
            <button type="submit" className="v-btn main" disabled={busy || !url || !key}>Link</button>
            <p className="v-sub">The key stays on this phone and is never put in a backup.</p>
          </form>
        )}
      </details>
      <BringIn onDone={async () => { await refreshSettings(); await refreshDay(); await load(); }} />
      <div className="v-card v-row"><span><h2>Backup</h2><span className="v-sub">Everything you logged, in one file</span></span><button type="button" className="v-btn" onClick={() => void backup()}>Save</button></div>
      {ready && (
        <div className="v-card v-row">
          <span><h2>Copy on your server</h2><span className="v-sub">{lastCloudBackup() ? `Saved ${ago(lastCloudBackup()!)}. Every three days by itself.` : 'Saved every three days by itself'}</span></span>
          <button type="button" className="v-btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const { date, backup: b } = await fetchCloudBackup();
              const r = await repo.restoreBackup(b, { mode: 'merge_keep_newer' });
              await refreshSettings();
              setToast(`Copy from ${date}: ${r.imported} entries brought back`);
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not bring it back.');
            } finally {
              setBusy(false);
            }
          }}>Bring back</button>
        </div>
      )}
      <Link to="/health" className="v-btn quiet">All readings</Link>
    </div>
  );
}

const LINKS: [string, string, string][] = [
  ['/data', 'Your data', 'Fitbit, Strava, Hevy file, backup'],
  ['/gym', 'My gym', 'The machines JKSC has'],
  ['/log', 'Log', 'Food, water, steps, cigarettes, any day'],
  ['/settings', 'Settings', 'Targets, reminders, theme, restore'],
  ['/history', 'History', 'Every day you logged'],
  ['/physique', 'Measurements', 'Tape, photos, body map'],
  ['/body', 'Body numbers', 'BMI, energy, body fat'],
  ['/discipline', 'Weekly review', 'How the week went'],
  ['/motivation', 'Why', 'Letter, rewards, milestones'],
  ['/timeline', 'Timeline', 'The story so far'],
];
export function More() {
  return (
    <div className="v-page">
      <Head title="More" />
      <div className="v-list v-card" style={{ paddingBlock: 6 }}>
        {LINKS.map(([to, l, sub]) => <Link key={to} to={to}><span><b>{l}</b><span className="v-sub" style={{ textAlign: 'left' }}>{sub}</span></span><Icon n="next" /></Link>)}
      </div>
    </div>
  );
}
