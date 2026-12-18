'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  PhoneCall,
  CalendarPlus,
  CheckCircle2,
  AlertCircle,
  Clock,
  AlertTriangle,
  LogIn,
  LogOut,
  Plus,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { LeadHistoryDrawer } from '@/components/LeadHistoryDrawer';
import { useAuth } from '@/lib/auth-context';
import { PIPELINE_STAGE_LABELS, PipelineStage } from '@/shared';

export default function EmployeePanelPage() {
  const { user } = useAuth();
  const [panel, setPanel] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [visitModalLead, setVisitModalLead] = useState<any>(null);
  const [visitDate, setVisitDate] = useState('');

  // Clean in-app modals instead of browser prompt()
  const [followUpTarget, setFollowUpTarget] = useState<any>(null);
  const [followUpOutcome, setFollowUpOutcome] = useState('');
  const [completeVisitTarget, setCompleteVisitTarget] = useState<any>(null);
  const [visitDiscussion, setVisitDiscussion] = useState('');
  const [visitBudget, setVisitBudget] = useState('');
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const loadPanel = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<any>('/pipeline/employee-panel');
      setPanel(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load daily desk');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPanel();
  }, [loadPanel]);

  const handleCheckIn = async () => {
    setErrorMsg('');
    try {
      await apiFetch('/employees/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({
          projectId: user?.sites?.[0]?.id,
          locationTag: user?.sites?.[0]?.name || 'Head Office',
        }),
      });
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not mark check-in');
    }
  };

  const handleCheckOut = async () => {
    setErrorMsg('');
    try {
      await apiFetch('/employees/attendance/check-out', { method: 'POST' });
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not mark check-out');
    }
  };

  const submitFollowUpDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpTarget || !followUpOutcome.trim()) return;
    setErrorMsg('');
    try {
      await apiFetch(`/pipeline/follow-ups/${followUpTarget.id}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({ outcome: followUpOutcome.trim() }),
      });
      setFollowUpTarget(null);
      setFollowUpOutcome('');
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not complete follow-up');
    }
  };

  const handleBookVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitModalLead || !visitDate) return;
    setErrorMsg('');
    try {
      await apiFetch('/pipeline/site-visits', {
        method: 'POST',
        body: JSON.stringify({
          leadId: visitModalLead.id,
          scheduledAt: new Date(visitDate).toISOString(),
        }),
      });
      setVisitModalLead(null);
      setVisitDate('');
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not schedule site visit');
    }
  };

  const submitVisitComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeVisitTarget || !visitDiscussion.trim()) return;
    setErrorMsg('');
    try {
      await apiFetch(`/pipeline/site-visits/${completeVisitTarget.id}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({
          discussionSummary: visitDiscussion.trim(),
          budgetDiscussed: visitBudget ? Number(visitBudget) : undefined,
        }),
      });
      setCompleteVisitTarget(null);
      setVisitDiscussion('');
      setVisitBudget('');
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not log site visit');
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setErrorMsg('');
    try {
      await apiFetch('/pipeline/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTaskTitle,
          dueDate: new Date().toISOString(),
        }),
      });
      setNewTaskTitle('');
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add task');
    }
  };

  const toggleTask = async (task: any) => {
    setErrorMsg('');
    try {
      const next = task.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
      await apiFetch(`/pipeline/tasks/${task.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      loadPanel();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update task');
    }
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-[#6E6F73]">Loading My Desk...</div>;
  }

  if (!panel) {
    return <div className="py-12 text-center text-sm text-[#A02B2D]">{errorMsg || 'Failed to load desk'}</div>;
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D] flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* Header + Attendance */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1D1E22]">Sales Executive Desk</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Welcome back, <strong className="text-[#1D1E22]">{user?.fullName}</strong> • {panel.today}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!panel.attendance ? (
            <button
              type="button"
              onClick={handleCheckIn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E6B4B] hover:bg-[#17543A] text-white text-xs font-semibold transition"
            >
              <LogIn className="w-4 h-4" />
              Mark Check-In
            </button>
          ) : !panel.attendance.checkOutAt ? (
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 rounded-lg bg-[#EEF7F2] border border-[#BBDCCB] text-xs font-semibold text-[#1E6B4B]">
                Checked In: {new Date(panel.attendance.checkInAt).toLocaleTimeString('en-IN')}
              </span>
              <button
                type="button"
                onClick={handleCheckOut}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D1E22] text-white text-xs font-semibold hover:bg-[#33353B]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Check Out
              </button>
            </div>
          ) : (
            <span className="px-3 py-2 rounded-lg bg-[#F1F0ED] text-xs font-semibold text-[#4B4B4D]">
              Shift Completed Today
            </span>
          )}
        </div>
      </div>

      {/* Missed Follow-up & Cross-Site Alerts */}
      {panel.counts.overdueFollowUps > 0 && (
        <div className="rounded-xl border border-[#E8C5C6] bg-[#FBF2F2] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#A02B2D] shrink-0" />
            <div className="text-xs text-[#1D1E22]">
              <strong className="text-[#A02B2D]">{panel.counts.overdueFollowUps} Missed / Overdue Follow-up(s)</strong> need immediate action today.
            </div>
          </div>
        </div>
      )}

      {panel.revisitAlerts?.length > 0 && (
        <div className="rounded-xl border border-[#B06D19]/35 bg-[#FDF6EA] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B06D19] shrink-0" />
            <div className="text-xs text-[#1D1E22]">
              <strong>{panel.revisitAlerts.length} Cross-Site Customer Revisit(s)</strong> in your queue — review prior site discussion before calling.
            </div>
          </div>
          {panel.revisitAlerts[0]?.customer?.id && (
            <Link
              href={`/crm/customers/${panel.revisitAlerts[0].customer.id}`}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg btn-primary"
            >
              Inspect Latest Revisit
            </Link>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Assigned Leads</div>
          <div className="text-2xl font-semibold mt-1">{panel.counts.myLeads}</div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Follow-ups Due</div>
          <div className="text-2xl font-semibold mt-1">
            {panel.counts.pendingFollowUps}{' '}
            <span className="text-sm text-[#A02B2D]">({panel.counts.overdueFollowUps} overdue)</span>
          </div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Scheduled Visits</div>
          <div className="text-2xl font-semibold mt-1">{panel.counts.upcomingVisits}</div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Pending Tasks</div>
          <div className="text-2xl font-semibold mt-1">{panel.counts.pendingTasks}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: My Leads + Site Visits */}
        <div className="lg:col-span-7 space-y-6">
          <div className="card-surface rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">My Active Leads</h2>
              <Link href="/crm/leads" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                View All Leads
              </Link>
            </div>
            <div className="space-y-2.5">
              {panel.myLeads.map((lead: any) => (
                <div
                  key={lead.id}
                  className="p-3.5 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveLeadId(lead.id)}
                        className="font-semibold text-sm text-[#A02B2D] hover:underline text-left"
                      >
                        {lead.customer?.fullName || 'Lead Customer'}
                      </button>
                      {lead.isCrossSiteRevisit && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF6EA] border border-[#E7C996] text-[#8A530F]">
                          Cross-Site History
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6E6F73] mt-0.5">
                      {lead.project?.name || 'Site'} • {PIPELINE_STAGE_LABELS[lead.stage as PipelineStage] || lead.stage} • {lead.customer?.primaryPhone || '-'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${lead.customer?.primaryPhone || ''}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EEF7F2] text-[#1E6B4B] text-xs font-semibold"
                    >
                      <PhoneCall className="w-3.5 h-3.5" /> Call
                    </a>
                    <button
                      type="button"
                      onClick={() => setVisitModalLead(lead)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FBF2F2] text-[#A02B2D] text-xs font-semibold border border-[#E8C5C6]"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" /> Book Visit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Site Visit Schedule */}
          <div className="card-surface rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold">Site Visit Schedule</h2>
            {panel.siteVisits.length === 0 ? (
              <p className="text-xs text-[#6E6F73]">No site visits scheduled yet.</p>
            ) : (
              <div className="space-y-2.5">
                {panel.siteVisits.map((v: any) => (
                  <div
                    key={v.id}
                    className="p-3 rounded-lg border border-[#E6E2DA] flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => v.lead?.id && setActiveLeadId(v.lead.id)}
                        className="font-semibold text-sm text-[#A02B2D] hover:underline text-left"
                      >
                        {v.customer.fullName} — {v.project.name}
                      </button>
                      <div className="text-[#6E6F73] mt-0.5">
                        {new Date(v.scheduledAt).toLocaleString('en-IN')} • Status: <strong>{v.status}</strong>
                      </div>
                    </div>
                    {v.status === 'SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => setCompleteVisitTarget(v)}
                        className="px-3 py-1.5 rounded-lg btn-primary font-semibold"
                      >
                        Mark Visited
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Follow-ups & Daily Tasks */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#B06D19]" />
              Follow-ups Queue
            </h2>
            <div className="space-y-2.5">
              {[...panel.overdueFollowUps, ...panel.pendingFollowUps].map((f: any) => (
                <div
                  key={f.id}
                  className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                    f.status === 'MISSED'
                      ? 'bg-[#FBF2F2] border-[#E8C5C6]'
                      : 'bg-[#FAF9F6] border-[#E6E2DA]'
                  }`}
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => f.lead?.id && setActiveLeadId(f.lead.id)}
                      className="font-semibold text-[#A02B2D] hover:underline text-left"
                    >
                      {f.customer.fullName} ({f.project.name})
                    </button>
                    <div className="text-[#6E6F73] mt-0.5">
                      {new Date(f.scheduledAt).toLocaleString('en-IN')} • {f.status}
                    </div>
                    {f.notes && <div className="mt-1 text-[#1D1E22]">{f.notes}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFollowUpTarget(f)}
                    className="px-2.5 py-1 rounded btn-primary font-semibold shrink-0"
                  >
                    Done
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Daily Sales Tasks</h2>
            <form onSubmit={handleAddTask} className="flex gap-2">
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add quick daily task..."
                className="flex-1 px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg btn-primary text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </form>

            <div className="space-y-2">
              {panel.tasks.map((t: any) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleTask(t)}
                  className="w-full p-2.5 rounded-lg border border-[#E6E2DA] flex items-center gap-2.5 text-left text-xs hover:bg-[#FAF9F6]"
                >
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      t.status === 'COMPLETED' ? 'text-[#1E6B4B]' : 'text-[#BDBFC1]'
                    }`}
                  />
                  <span className={t.status === 'COMPLETED' ? 'line-through text-[#6E6F73]' : 'font-medium'}>
                    {t.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Book Site Visit Modal */}
      {visitModalLead && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">
                Book Site Visit — {visitModalLead.customer.fullName}
              </h3>
              <button type="button" onClick={() => setVisitModalLead(null)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBookVisit} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Project</label>
                <div className="px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-medium">
                  {visitModalLead.project.name}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Visit Date & Time *</label>
                <input
                  type="datetime-local"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisitModalLead(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary text-xs font-semibold">
                  Confirm Site Visit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Follow-up Modal */}
      {followUpTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">
                Complete Follow-up — {followUpTarget.customer.fullName}
              </h3>
              <button type="button" onClick={() => setFollowUpTarget(null)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitFollowUpDone} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Call / Follow-up Outcome *</label>
                <textarea
                  required
                  rows={3}
                  value={followUpOutcome}
                  onChange={(e) => setFollowUpOutcome(e.target.value)}
                  placeholder="Customer confirmed weekend site visit..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFollowUpTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary text-xs font-semibold">
                  Save Outcome
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Site Visit Modal */}
      {completeVisitTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">
                Log Site Visit — {completeVisitTarget.customer.fullName}
              </h3>
              <button type="button" onClick={() => setCompleteVisitTarget(null)} className="p-1 rounded hover:bg-[#F8F6F2]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={submitVisitComplete} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">Discussion Summary *</label>
                <textarea
                  required
                  rows={3}
                  value={visitDiscussion}
                  onChange={(e) => setVisitDiscussion(e.target.value)}
                  placeholder="Units shown, customer preference, next step..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Budget Discussed (INR)</label>
                <input
                  type="number"
                  value={visitBudget}
                  onChange={(e) => setVisitBudget(e.target.value)}
                  placeholder="e.g. 7500000"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCompleteVisitTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary text-xs font-semibold">
                  Complete Visit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LeadHistoryDrawer
        leadId={activeLeadId}
        onClose={() => setActiveLeadId(null)}
        onUpdated={loadPanel}
      />
    </div>
  );
}
