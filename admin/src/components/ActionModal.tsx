import React, { useEffect, useState } from 'react';
import type { AdminReport, AdminUser, SosIncident } from '../types';

export type ModalConfig =
  | { type: 'moderate'; report: AdminReport; decision: 'verified' | 'rejected' | 'under_review' }
  | { type: 'user_status'; user: AdminUser }
  | { type: 'points'; user: AdminUser }
  | { type: 'sos_status'; incident: SosIncident; status: 'acknowledged' | 'resolved' }
  | null;

interface ActionModalProps {
  modal: ModalConfig;
  submitting: boolean;
  onClose: () => void;
  onConfirmModerate: (reportId: string, decision: 'verified' | 'rejected' | 'under_review', reason: string) => Promise<void>;
  onConfirmUserStatus: (userId: string, nextStatus: 'active' | 'suspended', reason: string) => Promise<void>;
  onConfirmPoints: (userId: string, points: number, reason: string) => Promise<void>;
  onConfirmSos: (incidentId: string, status: 'acknowledged' | 'resolved', notes: string) => Promise<void>;
}

const REPORT_PRESETS: Record<string, string[]> = {
  verified: ['Verified against corridor reports', 'Confirmed accurate hazard details'],
  rejected: ['Duplicate or stale report', 'Insufficient location or hazard evidence'],
  under_review: ['Escalated for field or supervisor verification'],
};

export function ActionModal({
  modal,
  submitting,
  onClose,
  onConfirmModerate,
  onConfirmUserStatus,
  onConfirmPoints,
  onConfirmSos,
}: ActionModalProps) {
  const [reason, setReason] = useState('');
  const [pointsDelta, setPointsDelta] = useState('50');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setValidationError(null);
    if (!modal) return;
    if (modal.type === 'moderate') {
      setReason(REPORT_PRESETS[modal.decision]?.[0] || '');
    } else if (modal.type === 'sos_status') {
      setReason(
        modal.status === 'acknowledged'
          ? 'Operator acknowledged incident and monitoring active status'
          : 'Incident confirmed resolved by operations console'
      );
    } else {
      setReason('');
    }
    if (modal.type === 'points') {
      setPointsDelta('50');
    }
  }, [modal]);

  if (!modal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const trimmed = reason.trim();

    if (modal.type === 'moderate') {
      if (trimmed.length < 3) {
        setValidationError('Please enter at least 3 characters for the audit reason.');
        return;
      }
      await onConfirmModerate(modal.report.id, modal.decision, trimmed);
      return;
    }

    if (modal.type === 'user_status') {
      if (trimmed.length < 3) {
        setValidationError('Please provide a reason (minimum 3 characters).');
        return;
      }
      const nextStatus = modal.user.account_status === 'active' ? 'suspended' : 'active';
      await onConfirmUserStatus(modal.user.id, nextStatus, trimmed);
      return;
    }

    if (modal.type === 'points') {
      const parsed = Number(pointsDelta);
      if (!Number.isInteger(parsed) || parsed === 0 || parsed < -5000 || parsed > 5000) {
        setValidationError('Enter a non-zero integer between -5000 and 5000.');
        return;
      }
      if (modal.user.points_balance + parsed < 0) {
        setValidationError('Adjustment would push this user into a negative points balance.');
        return;
      }
      if (trimmed.length < 5) {
        setValidationError('Audit reason must be at least 5 characters for ledger adjustments.');
        return;
      }
      await onConfirmPoints(modal.user.id, parsed, trimmed);
      return;
    }

    if (modal.type === 'sos_status') {
      await onConfirmSos(modal.incident.id, modal.status, trimmed || `Updated to ${modal.status}`);
    }
  };

  let title = '';
  let subtitle = '';
  let confirmLabel = 'Confirm Action';
  let confirmClass = 'btn btn-primary';

  if (modal.type === 'moderate') {
    const decisionTitle =
      modal.decision === 'verified'
        ? 'Verify Hazard Report (+25 Eco Pts)'
        : modal.decision === 'rejected'
        ? 'Reject Hazard Report'
        : 'Mark Report Under Review';
    title = decisionTitle;
    subtitle = `${modal.report.category.replace(/_/g, ' ')} • Severity: ${modal.report.severity}`;
    confirmLabel =
      modal.decision === 'verified'
        ? 'Verify Report'
        : modal.decision === 'rejected'
        ? 'Reject Report'
        : 'Move to Review';
    confirmClass = modal.decision === 'rejected' ? 'btn btn-danger' : 'btn btn-primary';
  } else if (modal.type === 'user_status') {
    const suspending = modal.user.account_status === 'active';
    title = suspending ? 'Suspend User Account' : 'Reactivate User Account';
    subtitle = `${modal.user.full_name} (${modal.user.email})`;
    confirmLabel = suspending ? 'Suspend Account' : 'Activate Account';
    confirmClass = suspending ? 'btn btn-danger' : 'btn btn-primary';
  } else if (modal.type === 'points') {
    title = 'Adjust Eco Points Ledger';
    subtitle = `${modal.user.full_name} • Current balance: ${modal.user.points_balance} pts`;
    confirmLabel = 'Apply Ledger Entry';
    confirmClass = 'btn btn-navy';
  } else if (modal.type === 'sos_status') {
    title = modal.status === 'acknowledged' ? 'Acknowledge SOS Incident' : 'Resolve SOS Incident';
    subtitle = `Incident ${modal.incident.id.slice(0, 8)} • Coordinates: ${modal.incident.latitude.toFixed(4)}, ${modal.incident.longitude.toFixed(4)}`;
    confirmLabel = modal.status === 'acknowledged' ? 'Acknowledge Incident' : 'Mark Resolved';
    confirmClass = modal.status === 'resolved' ? 'btn btn-navy' : 'btn btn-primary';
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{title}</h3>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={submitting}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {modal.type === 'moderate' && (
            <div className="preset-row">
              {(REPORT_PRESETS[modal.decision] || []).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="filter-pill"
                  onClick={() => setReason(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          )}

          {modal.type === 'points' && (
            <div className="field-group">
              <label className="field-label">Points Delta (integer, -5000 to +5000)</label>
              <div className="preset-row">
                {['25', '50', '100', '-25', '-50'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`filter-pill ${pointsDelta === val ? 'active' : ''}`}
                    onClick={() => setPointsDelta(val)}
                  >
                    {Number(val) > 0 ? `+${val}` : val} pts
                  </button>
                ))}
              </div>
              <input
                type="number"
                className="input"
                value={pointsDelta}
                onChange={(e) => setPointsDelta(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field-group">
            <label className="field-label">
              {modal.type === 'sos_status' ? 'Operator Notes' : 'Mandatory Audit Reason'}
            </label>
            <textarea
              className="input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                modal.type === 'sos_status'
                  ? 'Document response details or escalation outcome...'
                  : 'Enter audit log justification (recorded immutably)...'
              }
            />
          </div>

          {validationError && <div className="alert-banner alert-error">{validationError}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className={confirmClass} disabled={submitting}>
              {submitting ? 'Saving...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
