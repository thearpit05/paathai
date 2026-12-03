import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  API_URL,
  AdminApiError,
  adminFetch,
  getAdminToken,
  getAdminUser,
  setAdminToken,
  setAdminUser,
} from './api';
import { ActionModal, ModalConfig } from './components/ActionModal';
import { BarBreakdownCard, DonutBreakdownCard } from './components/Charts';
import {
  AlertTriangleIcon,
  AuditFileIcon,
  CompassPinIcon,
  GiftIcon,
  LeafIcon,
  MapPinIcon,
  OverviewIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  SosRadioIcon,
  UsersIcon,
} from './components/Icons';
import type {
  AdminReport,
  AdminReward,
  AdminUser,
  AdminUserSession,
  AnalyticsData,
  AuditLogEntry,
  SosIncident,
  Tab,
  ToastMessage,
} from './types';

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'verified':
    case 'active':
    case 'resolved':
    case 'healthy':
      return 'badge badge-success';
    case 'rejected':
    case 'suspended':
    case 'created':
    case 'high':
    case 'critical':
      return 'badge badge-danger';
    case 'pending':
    case 'under_review':
    case 'notification_pending':
    case 'notification_sent':
    case 'medium':
      return 'badge badge-warning';
    case 'acknowledged':
    case 'low':
      return 'badge badge-info';
    default:
      return 'badge badge-neutral';
  }
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));
  const [sessionUser, setSessionUser] = useState<AdminUserSession | null>(() => getAdminUser());
  const [tab, setTab] = useState<Tab>('overview');

  // Auth form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Operational data state
  const [loading, setLoading] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [rewards, setRewards] = useState<AdminReward[]>([]);
  const [sosList, setSosList] = useState<SosIncident[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Filters & search
  const [reportFilter, setReportFilter] = useState<string>('all');
  const [reportQuery, setReportQuery] = useState('');
  const [userFilter, setUserFilter] = useState<string>('all');
  const [userQuery, setUserQuery] = useState('');
  const [sosFilter, setSosFilter] = useState<string>('all');
  const [auditQuery, setAuditQuery] = useState('');

  // Reward creation state
  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardCategory, setRewardCategory] = useState('Mobility');
  const [rewardPartner, setRewardPartner] = useState('PAATHAI Partner');
  const [rewardCost, setRewardCost] = useState('200');
  const [rewardStock, setRewardStock] = useState('50');
  const [rewardTerms, setRewardTerms] = useState('');
  const [creatingReward, setCreatingReward] = useState(false);

  // Modal & toast state
  const [modal, setModal] = useState<ModalConfig>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], title: string, detail?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const signOut = useCallback(() => {
    setAdminToken(null);
    setAdminUser(null);
    setSessionUser(null);
    setAuthed(false);
    setAnalytics(null);
  }, []);

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [a, r, u, rw, s, al] = await Promise.all([
        adminFetch<AnalyticsData>('/admin/analytics'),
        adminFetch<AdminReport[]>('/admin/reports'),
        adminFetch<AdminUser[]>('/admin/users').catch((err) => {
          if (err instanceof AdminApiError && err.status === 401) throw err;
          return [];
        }),
        adminFetch<AdminReward[]>('/admin/rewards').catch((err) => {
          if (err instanceof AdminApiError && err.status === 401) throw err;
          return [];
        }),
        adminFetch<SosIncident[]>('/admin/sos'),
        adminFetch<AuditLogEntry[]>('/admin/audit-logs').catch((err) => {
          if (err instanceof AdminApiError && err.status === 401) throw err;
          return [];
        }),
      ]);
      setAnalytics(a);
      setReports(r);
      setUsers(u);
      setRewards(rw);
      setSosList(s);
      setAuditLogs(al);
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err: unknown) {
      if (err instanceof AdminApiError && err.status === 401) {
        signOut();
        setError('Your admin session expired. Please sign in again.');
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    } finally {
      setLoading(false);
    }
  }, [signOut]);

  useEffect(() => {
    if (authed) loadData();
  }, [authed, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAuthLoading(true);
    try {
      const data = await adminFetch<{ user: AdminUserSession; access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (!['moderator', 'admin', 'super_admin'].includes(data.user.role)) {
        throw new Error('Access denied: administrator or moderator role required.');
      }
      setAdminToken(data.access_token);
      setAdminUser(data.user);
      setSessionUser(data.user);
      setPassword('');
      setAuthed(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleModerate = async (
    reportId: string,
    decision: 'verified' | 'rejected' | 'under_review',
    reason: string,
  ) => {
    setModalSubmitting(true);
    try {
      await adminFetch(`/admin/reports/${reportId}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason }),
      });
      setModal(null);
      pushToast('success', 'Hazard moderation saved', `Report marked ${decision.replace('_', ' ')}`);
      await loadData();
    } catch (err: unknown) {
      pushToast('error', 'Moderation failed', err instanceof Error ? err.message : undefined);
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleUserStatus = async (userId: string, nextStatus: 'active' | 'suspended', reason: string) => {
    setModalSubmitting(true);
    try {
      await adminFetch(`/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ account_status: nextStatus, reason }),
      });
      setModal(null);
      pushToast('success', 'User status updated', `Account set to ${nextStatus}`);
      await loadData();
    } catch (err: unknown) {
      pushToast('error', 'Status update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleAdjustPoints = async (userId: string, points: number, reason: string) => {
    setModalSubmitting(true);
    try {
      await adminFetch(`/admin/users/${userId}/points`, {
        method: 'POST',
        body: JSON.stringify({ points, reason }),
      });
      setModal(null);
      pushToast('success', 'Ledger updated', `${points > 0 ? `+${points}` : points} Eco Points recorded`);
      await loadData();
    } catch (err: unknown) {
      pushToast('error', 'Points adjustment failed', err instanceof Error ? err.message : undefined);
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleUpdateSos = async (
    incidentId: string,
    status: 'acknowledged' | 'resolved',
    notes: string,
  ) => {
    setModalSubmitting(true);
    try {
      await adminFetch(`/admin/sos/${incidentId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status, notes }),
      });
      setModal(null);
      pushToast('success', 'SOS status updated', `Incident marked ${status}`);
      await loadData();
    } catch (err: unknown) {
      pushToast('error', 'SOS update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateReward = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingReward(true);
    try {
      const parsedStock = rewardStock.trim() === '' ? null : Number(rewardStock);
      await adminFetch('/admin/rewards', {
        method: 'POST',
        body: JSON.stringify({
          title: rewardTitle.trim(),
          category: rewardCategory,
          partner_name: rewardPartner.trim(),
          description: `${rewardTitle.trim()} offered via ${rewardPartner.trim()}`,
          points_cost: Number(rewardCost),
          stock_remaining: parsedStock,
          terms: rewardTerms.trim() || null,
        }),
      });
      setRewardTitle('');
      setRewardTerms('');
      pushToast('success', 'Reward added', `${rewardTitle.trim()} added to catalogue`);
      await loadData();
    } catch (err: unknown) {
      pushToast('error', 'Could not create reward', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingReward(false);
    }
  };

  // Filtered views
  const filteredReports = useMemo(() => {
    const q = reportQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportFilter !== 'all' && r.verification_status !== reportFilter) return false;
      if (!q) return true;
      return (
        r.category.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [reports, reportFilter, reportQuery]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== 'all' && u.account_status !== userFilter) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.home_city || '').toLowerCase().includes(q)
      );
    });
  }, [users, userFilter, userQuery]);

  const filteredSos = useMemo(() => {
    return sosList.filter((s) => (sosFilter === 'all' ? true : s.status === sosFilter));
  }, [sosList, sosFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.target_type.toLowerCase().includes(q) ||
        a.reason.toLowerCase().includes(q) ||
        a.actor_role.toLowerCase().includes(q),
    );
  }, [auditLogs, auditQuery]);

  if (!authed) {
    return (
      <div className="login-shell">
        <section className="login-hero">
          <div className="login-brand">
            <span className="brand-mark">
              <CompassPinIcon size={22} />
            </span>
            <div>
              <div className="brand-title">PAATHAI</div>
              <div className="brand-sub">Smarter. Safer. Greener.</div>
            </div>
          </div>

          <div className="hero-copy">
            <span className="hero-kicker">
              <ShieldCheckIcon size={14} /> Operations &amp; Safety Command
            </span>
            <h1>Unified Mobility Intelligence &amp; Safety Operations</h1>
            <p>
              Real-time hazard moderation, SOS incident response, verified environmental impact analytics,
              and immutable ledger oversight for the PAATHAI platform.
            </p>

            <div className="hero-pillars">
              <div className="pillar-card">
                <strong>RBAC &amp; Audit Compliance</strong>
                <span>Role-enforced access with mandatory audit trails for every moderation action.</span>
              </div>
              <div className="pillar-card">
                <strong>Live Safety Dispatch</strong>
                <span>Monitor active SOS incidents, coordinates, and incident resolution states.</span>
              </div>
              <div className="pillar-card">
                <strong>AI Road Intelligence</strong>
                <span>Review user-confirmed hazard classifications alongside community votes.</span>
              </div>
              <div className="pillar-card">
                <strong>Eco Ledger Governance</strong>
                <span>Oversee sustainable trip emissions, challenge bonuses, and rewards stock.</span>
              </div>
            </div>
          </div>

          <div className="hero-footer">
            <span>Roles allowed: moderator • admin • super_admin</span>
            <span>Session storage scoped to active browser tab</span>
          </div>
        </section>

        <section className="login-panel">
          <div className="login-card">
            <div className="login-card-header">
              <div style={{ color: '#1EA363', fontSize: 12, fontWeight: 800, letterSpacing: 1 }}>
                PAATHAI OPERATIONS
              </div>
              <h2>Admin Sign In</h2>
              <p>Authenticate with an authorized operator account to open the command console.</p>
            </div>

            {error && (
              <div className="alert-banner alert-error" style={{ marginBottom: 16 }}>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin}>
              <div className="field-group">
                <label className="field-label" htmlFor="admin-email">
                  Operator Email
                </label>
                <input
                  id="admin-email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@paathai.org"
                  type="email"
                  autoComplete="email"
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="admin-password">
                  Password
                </label>
                <div className="input-wrap">
                  <input
                    id="admin-password"
                    className="input"
                    style={{ paddingRight: 64 }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px 16px', marginTop: 6 }}
                disabled={authLoading}
              >
                {authLoading ? 'Verifying Credentials...' : 'Sign In to Admin Console'}
              </button>
            </form>

            <div className="api-pill">
              <span>API Target</span>
              <code title={API_URL}>{API_URL}</code>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const navItems: { id: Tab; label: string; icon: React.ReactNode; badge?: number; badgeTone?: 'danger' | 'warning' }[] = [
    { id: 'overview', label: 'Overview', icon: <OverviewIcon /> },
    {
      id: 'reports',
      label: 'Hazard Queue',
      icon: <AlertTriangleIcon />,
      badge: analytics?.pending_reports || 0,
      badgeTone: analytics?.pending_reports ? 'warning' : undefined,
    },
    { id: 'sos', label: 'SOS Monitor', icon: <SosRadioIcon />, badge: analytics?.active_sos_incidents || 0, badgeTone: analytics?.active_sos_incidents ? 'danger' : undefined },
    { id: 'users', label: 'Users & Ledger', icon: <UsersIcon /> },
    { id: 'rewards', label: 'Rewards Catalog', icon: <GiftIcon /> },
    { id: 'audit', label: 'Audit Logs', icon: <AuditFileIcon /> },
  ];

  const pageMeta: Record<Tab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Operations Command Overview',
      subtitle: 'Live platform health, sustainable mobility metrics, hazard queue, and SOS activity.',
    },
    reports: {
      title: 'Community Hazard Moderation',
      subtitle: 'Review submitted road hazards, AI classification metadata, and award verification points.',
    },
    sos: {
      title: 'SOS Incident Monitoring',
      subtitle: 'Track emergency triggers, review coordinates, and transition incident response states.',
    },
    users: {
      title: 'User & Eco Ledger Management',
      subtitle: 'Search commuters, control account status, and perform audited Eco Point adjustments.',
    },
    rewards: {
      title: 'Eco Rewards Catalogue',
      subtitle: 'Publish partner mobility rewards and inspect active redemption inventory.',
    },
    audit: {
      title: 'Immutable Audit Ledger',
      subtitle: 'Trace every moderation, account status, points adjustment, and SOS state change.',
    },
  };

  const pendingReportsPreview = reports.filter((r) => ['pending', 'under_review'].includes(r.verification_status)).slice(0, 4);
  const activeSosPreview = sosList.filter((s) => s.status !== 'resolved').slice(0, 4);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="login-brand" style={{ padding: '4px 6px' }}>
            <span className="brand-mark">
              <CompassPinIcon size={20} />
            </span>
            <div>
              <div className="brand-title">PAATHAI</div>
              <div className="brand-sub">Operations Console</div>
            </div>
          </div>

          <div>
            <div className="nav-section-label">Workspace</div>
            <nav className="nav-list" aria-label="Admin Navigation">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <span className="nav-item-left">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {Boolean(item.badge) && (
                    <span className={`nav-badge ${item.badgeTone || ''}`}>{item.badge}</span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>

        <div className="sidebar-footer">
          {sessionUser && (
            <div className="operator-card">
              <div className="operator-name">{sessionUser.full_name}</div>
              <div className="operator-email">{sessionUser.email}</div>
              <span className="operator-role">{sessionUser.role.replace('_', ' ')}</span>
            </div>
          )}
          <button type="button" className="btn btn-ghost-dark" onClick={signOut}>
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{pageMeta[tab].title}</h1>
            <p className="topbar-sub">{pageMeta[tab].subtitle}</p>
          </div>

          <div className="topbar-actions">
            <span className="status-pill">
              <span className={`status-dot ${analytics?.service_health === 'healthy' ? '' : 'danger'}`} />
              API: {analytics?.service_health || (loading ? 'checking...' : 'unknown')}
            </span>
            {lastSyncedAt && <span className="status-pill tabular">Synced {lastSyncedAt}</span>}
            {Boolean(analytics?.active_sos_incidents) && tab !== 'sos' && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setTab('sos')}>
                {analytics?.active_sos_incidents} Active SOS
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadData} disabled={loading}>
              <RefreshIcon className={loading ? 'spinning' : undefined} />
              {loading ? 'Syncing...' : 'Refresh'}
            </button>
          </div>
        </header>

        <main className="content-area">
          {error && (
            <div className="alert-banner alert-error">
              <span>{error}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={loadData}>
                Retry
              </button>
            </div>
          )}

          {tab === 'overview' && analytics && (
            <>
              <section className="kpi-grid">
                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Active Commuters</span>
                    <span className="kpi-icon"><UsersIcon /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.active_users}</div>
                  <div className="kpi-foot tabular">{analytics.total_users} total registered profiles</div>
                </div>

                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Verified Trips</span>
                    <span className="kpi-icon info"><CompassPinIcon size={18} /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.completed_trips}</div>
                  <div className="kpi-foot tabular">{analytics.total_trips} total journeys started</div>
                </div>

                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Pending Hazards</span>
                    <span className="kpi-icon warning"><AlertTriangleIcon /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.pending_reports}</div>
                  <div className="kpi-foot tabular">
                    {analytics.verified_reports} verified / {analytics.total_reports} total ({analytics.ai_assisted_reports || 0} AI-confirmed)
                  </div>
                </div>

                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Active SOS Incidents</span>
                    <span className="kpi-icon danger"><SosRadioIcon /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.active_sos_incidents}</div>
                  <div className="kpi-foot">Real-time operator attention queue</div>
                </div>

                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Estimated CO2 Saved</span>
                    <span className="kpi-icon"><LeafIcon /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.total_co2_saved_kg ?? 0} kg</div>
                  <div className="kpi-foot">Versus single-occupancy car baseline</div>
                </div>

                <div className="card kpi-card">
                  <div className="kpi-head">
                    <span className="kpi-label">Eco Points &amp; Rewards</span>
                    <span className="kpi-icon info"><GiftIcon /></span>
                  </div>
                  <div className="kpi-value tabular">{analytics.total_points_awarded.toLocaleString()}</div>
                  <div className="kpi-foot tabular">{analytics.rewards_redeemed} partner redemptions</div>
                </div>
              </section>

              <section className="analytics-grid">
                <DonutBreakdownCard
                  title="Completed Trips by Mode"
                  subtitle="Modal split across verified sustainable journeys"
                  data={analytics.mode_breakdown}
                  emptyText="No completed trips recorded yet."
                />
                <BarBreakdownCard
                  title="Hazard Category Distribution"
                  subtitle="Reported corridor incidents grouped by type"
                  data={analytics.hazard_categories}
                  emptyText="No hazard reports submitted yet."
                  accentColor="#D97706"
                />
                <BarBreakdownCard
                  title="SOS Lifecycle Breakdown"
                  subtitle="Current state distribution across emergency incidents"
                  data={analytics.sos_by_status}
                  emptyText="No SOS incidents recorded."
                  accentColor="#D94343"
                />
              </section>

              <section className="analytics-grid">
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Pending Hazard Queue</h3>
                      <p className="card-subtitle">Top unreviewed road reports needing moderation</p>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('reports')}>
                      View All
                    </button>
                  </div>
                  {pendingReportsPreview.length === 0 ? (
                    <div className="empty-state" style={{ padding: '20px 8px' }}>
                      Moderation queue is clear.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {pendingReportsPreview.map((r) => (
                        <div key={r.id} style={{ padding: 12, borderRadius: 10, border: '1px solid #E5ECE9', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                          <div>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13 }}>{r.category.replace(/_/g, ' ').toUpperCase()}</strong>
                              <span className={statusBadgeClass(r.severity)}>{r.severity}</span>
                            </div>
                            <div style={{ fontSize: 12, color: '#52635C', marginTop: 4 }}>{r.description}</div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'moderate', report: r, decision: 'verified' })}>
                              Verify
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => setModal({ type: 'moderate', report: r, decision: 'rejected' })}>
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Active SOS Queue</h3>
                      <p className="card-subtitle">Unresolved emergency triggers requiring response</p>
                    </div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('sos')}>
                      Open SOS Monitor
                    </button>
                  </div>
                  {activeSosPreview.length === 0 ? (
                    <div className="empty-state" style={{ padding: '20px 8px' }}>
                      No unresolved SOS incidents.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {activeSosPreview.map((s) => (
                        <div key={s.id} style={{ padding: 12, borderRadius: 10, border: '1px solid #F6D5D5', background: '#FFFBFB', display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                          <div>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <strong style={{ fontSize: 13 }}>SOS {s.id.slice(0, 8)}</strong>
                              <span className={statusBadgeClass(s.status)}>{s.status.replace(/_/g, ' ')}</span>
                            </div>
                            <div style={{ fontSize: 12, color: '#52635C', marginTop: 4 }}>
                              {s.latitude.toFixed(4)}, {s.longitude.toFixed(4)} • {formatDateTime(s.created_at)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'sos_status', incident: s, status: 'acknowledged' })}>
                              Acknowledge
                            </button>
                            <button type="button" className="btn btn-navy btn-sm" onClick={() => setModal({ type: 'sos_status', incident: s, status: 'resolved' })}>
                              Resolve
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {tab === 'reports' && (
            <>
              <div className="toolbar">
                <div className="search-box">
                  <SearchIcon className="search-icon" />
                  <input
                    className="input search-input"
                    value={reportQuery}
                    onChange={(e) => setReportQuery(e.target.value)}
                    placeholder="Search category, description, or ID..."
                  />
                </div>
                <div className="filter-pills">
                  {['all', 'pending', 'under_review', 'verified', 'rejected'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-pill ${reportFilter === st ? 'active' : ''}`}
                      onClick={() => setReportFilter(st)}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="card table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Hazard &amp; AI Context</th>
                        <th>Severity &amp; Status</th>
                        <th>Community Signals</th>
                        <th>Location &amp; Timestamp</th>
                        <th>Moderation Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReports.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty-state">
                            No hazard reports match the selected filter.
                          </td>
                        </tr>
                      ) : (
                        filteredReports.map((r) => (
                          <tr key={r.id}>
                            <td style={{ maxWidth: 340 }}>
                              <div style={{ fontWeight: 700, color: '#0A1F44' }}>
                                {r.category.replace(/_/g, ' ').toUpperCase()}
                              </div>
                              <div style={{ color: '#52635C', marginTop: 4 }}>{r.description}</div>
                              {r.ai_suggested_category && (
                                <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  <span className="badge badge-info">
                                    AI Draft: {r.ai_suggested_category}
                                    {typeof r.ai_confidence === 'number' ? ` (${Math.round(r.ai_confidence * 100)}%)` : ''}
                                  </span>
                                  {r.ai_user_confirmed && <span className="badge badge-success">User Confirmed</span>}
                                </div>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
                                <span className={statusBadgeClass(r.severity)}>Severity: {r.severity}</span>
                                <span className={statusBadgeClass(r.verification_status)}>
                                  {r.verification_status.replace(/_/g, ' ')}
                                </span>
                              </div>
                            </td>
                            <td className="tabular">
                              <div><strong>{r.confirmations_count}</strong> confirmations</div>
                              <div style={{ color: '#76857F', marginTop: 2 }}>{r.disputes_count} disputes</div>
                            </td>
                            <td>
                              <a
                                className="map-link"
                                href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=16/${r.latitude}/${r.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MapPinIcon /> {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                              </a>
                              <div style={{ fontSize: 12, color: '#76857F', marginTop: 4 }}>
                                {formatDateTime(r.created_at)}
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => setModal({ type: 'moderate', report: r, decision: 'verified' })}
                                >
                                  Verify (+25)
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setModal({ type: 'moderate', report: r, decision: 'under_review' })}
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setModal({ type: 'moderate', report: r, decision: 'rejected' })}
                                >
                                  Reject
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'users' && (
            <>
              <div className="toolbar">
                <div className="search-box">
                  <SearchIcon className="search-icon" />
                  <input
                    className="input search-input"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Search name, email, or city..."
                  />
                </div>
                <div className="filter-pills">
                  {['all', 'active', 'suspended'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-pill ${userFilter === st ? 'active' : ''}`}
                      onClick={() => setUserFilter(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="card table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>User Profile</th>
                        <th>City</th>
                        <th>Verification &amp; Status</th>
                        <th>Eco Balance</th>
                        <th>Joined</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="empty-state">
                            {users.length === 0
                              ? 'User list unavailable for current role or empty.'
                              : 'No users match the search filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <div style={{ fontWeight: 700, color: '#0A1F44' }}>{u.full_name}</div>
                              <div style={{ fontSize: 12, color: '#52635C' }}>{u.email}</div>
                            </td>
                            <td>{u.home_city || '—'}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <span className={statusBadgeClass(u.account_status)}>{u.account_status}</span>
                                <span className={`badge ${u.email_verified ? 'badge-info' : 'badge-neutral'}`}>
                                  {u.email_verified ? 'Email Verified' : 'Unverified'}
                                </span>
                              </div>
                            </td>
                            <td className="tabular">
                              <strong>{u.points_balance.toLocaleString()}</strong> pts
                            </td>
                            <td style={{ color: '#76857F' }}>{formatDateTime(u.created_at)}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="btn btn-navy btn-sm"
                                  onClick={() => setModal({ type: 'points', user: u })}
                                >
                                  Adjust Points
                                </button>
                                <button
                                  type="button"
                                  className={`btn btn-sm ${u.account_status === 'active' ? 'btn-danger' : 'btn-primary'}`}
                                  onClick={() => setModal({ type: 'user_status', user: u })}
                                >
                                  {u.account_status === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'rewards' && (
            <>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Publish New Partner Reward</h3>
                    <p className="card-subtitle">Entries are immediately auditable and redeemable via atomic ledger checks</p>
                  </div>
                </div>
                <form onSubmit={handleCreateReward} className="reward-form-grid">
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Reward Title</label>
                    <input
                      className="input"
                      value={rewardTitle}
                      onChange={(e) => setRewardTitle(e.target.value)}
                      placeholder="e.g., Metro Commute Pass"
                      required
                    />
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Category</label>
                    <select className="input" value={rewardCategory} onChange={(e) => setRewardCategory(e.target.value)}>
                      <option value="Mobility">Mobility</option>
                      <option value="Transit">Transit</option>
                      <option value="Retail">Retail</option>
                      <option value="Sustainability">Sustainability</option>
                    </select>
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Partner Name</label>
                    <input
                      className="input"
                      value={rewardPartner}
                      onChange={(e) => setRewardPartner(e.target.value)}
                      placeholder="Partner organization"
                      required
                    />
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Points Cost</label>
                    <input
                      className="input"
                      type="number"
                      min={10}
                      max={100000}
                      value={rewardCost}
                      onChange={(e) => setRewardCost(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Stock (blank = unlimited)</label>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      value={rewardStock}
                      onChange={(e) => setRewardStock(e.target.value)}
                    />
                  </div>
                  <div className="field-group" style={{ marginBottom: 0 }}>
                    <label className="field-label">Terms (optional)</label>
                    <input
                      className="input"
                      value={rewardTerms}
                      onChange={(e) => setRewardTerms(e.target.value)}
                      placeholder="Validity / notes"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={creatingReward}>
                    {creatingReward ? 'Publishing...' : 'Add Reward'}
                  </button>
                </form>
              </div>

              <div className="card table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Reward Title</th>
                        <th>Partner &amp; Category</th>
                        <th>Cost</th>
                        <th>Inventory</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rewards.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty-state">
                            No rewards configured or admin permission required.
                          </td>
                        </tr>
                      ) : (
                        rewards.map((rw) => (
                          <tr key={rw.id}>
                            <td>
                              <div style={{ fontWeight: 700, color: '#0A1F44' }}>{rw.title}</div>
                              <div style={{ fontSize: 12, color: '#52635C' }}>{rw.description}</div>
                            </td>
                            <td>
                              <div>{rw.partner_name}</div>
                              <span className="badge badge-neutral" style={{ marginTop: 4 }}>{rw.category}</span>
                            </td>
                            <td className="tabular"><strong>{rw.points_cost}</strong> pts</td>
                            <td className="tabular">{rw.stock_remaining ?? 'Unlimited'}</td>
                            <td>
                              <span className={`badge ${rw.is_active ? 'badge-success' : 'badge-neutral'}`}>
                                {rw.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'sos' && (
            <>
              <div className="toolbar">
                <div className="filter-pills">
                  {['all', 'created', 'notification_pending', 'notification_sent', 'acknowledged', 'resolved'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-pill ${sosFilter === st ? 'active' : ''}`}
                      onClick={() => setSosFilter(st)}
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="card table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Incident &amp; Trigger</th>
                        <th>Status</th>
                        <th>Coordinates</th>
                        <th>Operator Notes</th>
                        <th>Triggered</th>
                        <th>Response</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSos.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="empty-state">
                            No SOS incidents match the selected state.
                          </td>
                        </tr>
                      ) : (
                        filteredSos.map((s) => (
                          <tr key={s.id}>
                            <td>
                              <strong style={{ color: '#0A1F44' }}>{s.id.slice(0, 12)}</strong>
                              <div style={{ fontSize: 12, color: '#52635C', marginTop: 2 }}>
                                Source: {s.trigger_source || 'mobile_sos'}
                              </div>
                            </td>
                            <td>
                              <span className={statusBadgeClass(s.status)}>
                                {s.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td>
                              <a
                                className="map-link"
                                href={`https://www.openstreetmap.org/?mlat=${s.latitude}&mlon=${s.longitude}#map=16/${s.latitude}/${s.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MapPinIcon /> {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                              </a>
                            </td>
                            <td style={{ maxWidth: 260, color: '#52635C' }}>{s.notes || 'None'}</td>
                            <td style={{ color: '#76857F' }}>{formatDateTime(s.created_at)}</td>
                            <td>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => setModal({ type: 'sos_status', incident: s, status: 'acknowledged' })}
                                >
                                  Acknowledge
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-navy btn-sm"
                                  onClick={() => setModal({ type: 'sos_status', incident: s, status: 'resolved' })}
                                >
                                  Resolve
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === 'audit' && (
            <>
              <div className="toolbar">
                <div className="search-box">
                  <SearchIcon className="search-icon" />
                  <input
                    className="input search-input"
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                    placeholder="Filter by action, target type, actor role, or reason..."
                  />
                </div>
                <span className="badge badge-neutral tabular">{filteredAudit.length} entries</span>
              </div>

              <div className="card table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Action</th>
                        <th>Actor Role</th>
                        <th>Target</th>
                        <th>Mandatory Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAudit.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="empty-state">
                            No audit log records found.
                          </td>
                        </tr>
                      ) : (
                        filteredAudit.map((a) => (
                          <tr key={a.id}>
                            <td style={{ whiteSpace: 'nowrap', color: '#76857F' }}>{formatDateTime(a.created_at)}</td>
                            <td>
                              <span className="badge badge-info">{a.action.replace(/_/g, ' ')}</span>
                            </td>
                            <td>
                              <span className="badge badge-neutral">{a.actor_role}</span>
                            </td>
                            <td className="tabular">
                              <strong>{a.target_type}</strong>:{a.target_id.slice(0, 12)}
                            </td>
                            <td style={{ maxWidth: 380, color: '#14211C' }}>{a.reason}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      <ActionModal
        modal={modal}
        submitting={modalSubmitting}
        onClose={() => !modalSubmitting && setModal(null)}
        onConfirmModerate={handleModerate}
        onConfirmUserStatus={handleUserStatus}
        onConfirmPoints={handleAdjustPoints}
        onConfirmSos={handleUpdateSos}
      />

      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>
              <strong>{t.title}</strong>
              {t.detail && <div>{t.detail}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
