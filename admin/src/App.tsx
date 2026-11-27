import React, { useEffect, useState } from 'react';
import { adminFetch, getAdminToken, setAdminToken } from './api';

type Tab = 'overview' | 'reports' | 'users' | 'rewards' | 'sos' | 'audit';

interface AnalyticsData {
  total_users: number;
  active_users: number;
  total_trips: number;
  completed_trips: number;
  total_reports: number;
  pending_reports: number;
  verified_reports: number;
  ai_assisted_reports?: number;
  active_sos_incidents: number;
  total_points_awarded: number;
  rewards_redeemed: number;
  total_co2_saved_kg?: number;
  mode_breakdown?: Record<string, number>;
  hazard_categories?: Record<string, number>;
  sos_by_status?: Record<string, number>;
  service_health: string;
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));
  const [tab, setTab] = useState<Tab>('overview');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [rewards, setRewards] = useState<any[]>([]);
  const [sosList, setSosList] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardCost, setRewardCost] = useState('200');
  const [rewardPartner, setRewardPartner] = useState('PAATHAI Partner');

  const loadData = async () => {
    setError(null);
    try {
      const [a, r, u, rw, s, al] = await Promise.all([
        adminFetch<AnalyticsData>('/admin/analytics'),
        adminFetch<any[]>('/admin/reports'),
        adminFetch<any[]>('/admin/users').catch(() => []),
        adminFetch<any[]>('/admin/rewards').catch(() => []),
        adminFetch<any[]>('/admin/sos'),
        adminFetch<any[]>('/admin/audit-logs').catch(() => []),
      ]);
      setAnalytics(a);
      setReports(r);
      setUsers(u);
      setRewards(rw);
      setSosList(s);
      setAuditLogs(al);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    }
  };

  useEffect(() => {
    if (authed) loadData();
  }, [authed]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const data = await adminFetch<{ user: { role: string }; access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (!['moderator', 'admin', 'super_admin'].includes(data.user.role)) {
        throw new Error('Access denied: administrator role required.');
      }
      setAdminToken(data.access_token);
      setAuthed(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const moderate = async (id: string, decision: 'verified' | 'rejected') => {
    const reason = window.prompt(`Enter mandatory reason to mark report ${decision}:`);
    if (!reason || reason.trim().length < 3) return;
    await adminFetch(`/admin/reports/${id}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason: reason.trim() }),
    });
    loadData();
  };

  const toggleUserStatus = async (u: any) => {
    const nextStatus = u.account_status === 'active' ? 'suspended' : 'active';
    const reason = window.prompt(`Enter reason to set user ${nextStatus}:`);
    if (!reason || reason.trim().length < 3) return;
    await adminFetch(`/admin/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ account_status: nextStatus, reason: reason.trim() }),
    });
    loadData();
  };

  const adjustPoints = async (userId: string) => {
    const ptsStr = window.prompt('Points delta (e.g., 50 or -50):');
    const reason = window.prompt('Audit reason for points adjustment:');
    if (!ptsStr || !reason) return;
    await adminFetch(`/admin/users/${userId}/points`, {
      method: 'POST',
      body: JSON.stringify({ points: Number(ptsStr), reason }),
    });
    loadData();
  };

  const createReward = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminFetch('/admin/rewards', {
      method: 'POST',
      body: JSON.stringify({
        title: rewardTitle,
        category: 'Mobility',
        partner_name: rewardPartner,
        description: `${rewardTitle} offered via ${rewardPartner}`,
        points_cost: Number(rewardCost),
        stock_remaining: 50,
      }),
    });
    setRewardTitle('');
    loadData();
  };

  const updateSos = async (id: string, status: 'acknowledged' | 'resolved') => {
    await adminFetch(`/admin/sos/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, notes: `Updated by admin console to ${status}` }),
    });
    loadData();
  };

  if (!authed) {
    return (
      <div style={{ maxWidth: 420, margin: '80px auto', background: '#fff', padding: 32, borderRadius: 16, boxShadow: '0 6px 24px rgba(10,31,68,0.08)' }}>
        <div style={{ color: '#1EA363', fontWeight: 800, letterSpacing: 1.5, fontSize: 12 }}>PAATHAI OPERATIONS</div>
        <h1 style={{ margin: '8px 0 16px' }}>Admin Sign In</h1>
        {error && <div style={{ background: '#FCEAEA', color: '#D94343', padding: 10, borderRadius: 8, marginBottom: 12 }}>{error}</div>}
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin email" type="email" required style={inputStyle} />
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" required style={inputStyle} />
          <button type="submit" style={btnStyle}>Sign In to Admin Console</button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: '#123D30', color: '#fff', padding: '16px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <strong style={{ fontSize: 20 }}>PAATHAI Admin Console</strong>
          <span style={{ marginLeft: 12, fontSize: 13, color: '#E4F3E9' }}>Smarter. Safer. Greener.</span>
        </div>
        <button
          onClick={() => { setAdminToken(null); setAuthed(false); }}
          style={{ background: '#D94343', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontWeight: 700 }}
        >
          Sign Out
        </button>
      </header>

      <nav style={{ background: '#fff', borderBottom: '1px solid #E1E7E4', padding: '10px 28px', display: 'flex', gap: 10 }}>
        {(['overview', 'reports', 'users', 'rewards', 'sos', 'audit'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              background: tab === t ? '#1EA363' : '#F4F6F9',
              color: tab === t ? '#fff' : '#18251F',
            }}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </nav>

      <main style={{ padding: 28, maxWidth: 1180, width: '100%', margin: '0 auto' }}>
        {error && <div style={{ background: '#FCEAEA', color: '#D94343', padding: 12, borderRadius: 8, marginBottom: 16 }}>{error}</div>}

        {tab === 'overview' && analytics && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            {Object.entries(analytics).map(([k, v]) => (
              <div key={k} style={cardStyle}>
                <div style={{ fontSize: 12, color: '#758179', textTransform: 'uppercase', fontWeight: 700 }}>{k.replace(/_/g, ' ')}</div>
                <div style={{ fontSize: typeof v === 'object' ? 14 : 26, fontWeight: 800, color: '#123D30', marginTop: 6 }}>
                  {typeof v === 'object' && v !== null
                    ? Object.entries(v).map(([sk, sv]) => `${sk}: ${sv}`).join(' • ') || 'None yet'
                    : String(v)}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'reports' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2>Community Hazard Moderation</h2>
            {reports.map((r) => (
              <div key={r.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{r.category.toUpperCase()} ({r.severity})</strong>
                  <span>Status: <b>{r.verification_status}</b></span>
                </div>
                <p>{r.description}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={btnStyle} onClick={() => moderate(r.id, 'verified')}>Verify (+25 pts)</button>
                  <button style={{ ...btnStyle, background: '#D94343' }} onClick={() => moderate(r.id, 'rejected')}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2>User Management</h2>
            {users.map((u) => (
              <div key={u.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{u.full_name}</strong> ({u.email}) • {u.points_balance} pts • <b>{u.account_status}</b>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={btnStyle} onClick={() => adjustPoints(u.id)}>Adjust Points</button>
                  <button style={{ ...btnStyle, background: '#0A1F44' }} onClick={() => toggleUserStatus(u)}>
                    {u.account_status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'rewards' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2>Reward Catalogue Management</h2>
            <form onSubmit={createReward} style={{ ...cardStyle, display: 'flex', gap: 10 }}>
              <input value={rewardTitle} onChange={(e) => setRewardTitle(e.target.value)} placeholder="Reward title" required style={inputStyle} />
              <input value={rewardPartner} onChange={(e) => setRewardPartner(e.target.value)} placeholder="Partner" required style={inputStyle} />
              <input value={rewardCost} onChange={(e) => setRewardCost(e.target.value)} placeholder="Cost" type="number" required style={{ ...inputStyle, width: 100 }} />
              <button type="submit" style={btnStyle}>Add Reward</button>
            </form>
            {rewards.map((rw) => (
              <div key={rw.id} style={cardStyle}>
                <strong>{rw.title}</strong> — {rw.points_cost} pts ({rw.partner_name}) • Stock: {rw.stock_remaining ?? 'Unlimited'}
              </div>
            ))}
          </div>
        )}

        {tab === 'sos' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2>SOS Incident Monitoring</h2>
            {sosList.map((s) => (
              <div key={s.id} style={cardStyle}>
                <div><strong>Incident {s.id}</strong> — Status: <b>{s.status}</b></div>
                <div>Coordinates: {s.latitude}, {s.longitude} • Notes: {s.notes || 'None'}</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button style={btnStyle} onClick={() => updateSos(s.id, 'acknowledged')}>Acknowledge</button>
                  <button style={{ ...btnStyle, background: '#0A1F44' }} onClick={() => updateSos(s.id, 'resolved')}>Resolve</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'audit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2>Immutable Audit Logs</h2>
            {auditLogs.map((a) => (
              <div key={a.id} style={cardStyle}>
                <div><strong>{a.action}</strong> by {a.actor_role} on {a.target_type}:{a.target_id}</div>
                <div style={{ fontSize: 13, color: '#758179' }}>Reason: {a.reason} • {a.created_at}</div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: '#fff',
  padding: 18,
  borderRadius: 12,
  border: '1px solid #E1E7E4',
};

const inputStyle: React.CSSProperties = {
  padding: '10px 12px',
  borderRadius: 8,
  border: '1px solid #CBD5E1',
  fontSize: 14,
};

const btnStyle: React.CSSProperties = {
  background: '#1EA363',
  color: '#fff',
  border: 'none',
  padding: '10px 16px',
  borderRadius: 8,
  fontWeight: 700,
  cursor: 'pointer',
};
