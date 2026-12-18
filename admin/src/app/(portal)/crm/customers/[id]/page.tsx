'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  Mail,
  MapPin,
  Calendar,
  FileText,
  UserCheck,
  Building2,
  Receipt,
  LifeBuoy,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  formatCurrencyINR,
  LEAD_PRIORITY_LABELS,
  PIPELINE_STAGE_LABELS,
  PipelineStage,
} from '@/shared';

export default function Customer360Page() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [channel, setChannel] = useState('CALL');
  const [summary, setSummary] = useState('');
  const [outcome, setOutcome] = useState('CONNECTED');
  const [followUpAt, setFollowUpAt] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const load360 = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<any>(`/crm/customers/${params.id}/360`);
      setData(res);
      if (res.leads?.length > 0 && !selectedLeadId) {
        setSelectedLeadId(res.leads[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Customer 360 profile');
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    load360();
  }, [load360]);

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId || !summary.trim()) return;
    setErrorMsg('');
    try {
      await apiFetch(`/crm/leads/${selectedLeadId}/interactions`, {
        method: 'POST',
        body: JSON.stringify({ channel, outcome, summary }),
      });
      setSummary('');
      load360();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not log interaction');
    }
  };

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId || !followUpAt) return;
    setErrorMsg('');
    try {
      await apiFetch('/pipeline/follow-ups', {
        method: 'POST',
        body: JSON.stringify({
          leadId: selectedLeadId,
          scheduledAt: new Date(followUpAt).toISOString(),
          channel,
          notes: followUpNotes,
        }),
      });
      setFollowUpAt('');
      setFollowUpNotes('');
      load360();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not schedule follow-up');
    }
  };

  const handleCompleteFollowUp = async (followUpId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/pipeline/follow-ups/${followUpId}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({ outcome: 'Completed from Customer 360°' }),
      });
      load360();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not complete follow-up');
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-[#6E6F73]">Loading Customer 360° Profile...</div>;
  }

  if (!data) {
    return <div className="py-16 text-center text-sm text-red-600">Customer not found.</div>;
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D]">
          {errorMsg}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Link
          href="/crm/leads"
          className="p-2 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF9F6]"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold">{data.fullName}</h1>
            <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-[#A02B2D] text-white font-semibold">
              {data.customerCode}
            </span>
            {data.crossSiteSummary?.uniqueProjectsCount > 1 && (
              <span className="px-2.5 py-1 rounded-full bg-[#FDF6EA] border border-[#B06D19]/40 text-xs font-semibold text-[#8A530F]">
                Multi-Site Customer ({data.crossSiteSummary.uniqueProjectsCount} Projects)
              </span>
            )}
          </div>
          <p className="text-sm text-[#6E6F73] mt-1">
            {data.primaryPhone} {data.email ? `• ${data.email}` : ''} {data.city ? `• ${data.city}` : ''}
          </p>
        </div>
      </div>

      {/* Cross-Site 360 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Projects Inquired</div>
          <div className="text-2xl font-semibold mt-1">{data.crossSiteSummary.uniqueProjectsCount}</div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Completed Site Visits</div>
          <div className="text-2xl font-semibold mt-1">{data.crossSiteSummary.totalCompletedVisits}</div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Preferred Config / Budget</div>
          <div className="text-lg font-semibold mt-1">
            {data.preferredConfig || 'Any'} • {data.preferredBudgetMax ? formatCurrencyINR(data.preferredBudgetMax) : 'TBD'}
          </div>
        </div>
        <div className="card-surface rounded-xl p-4">
          <div className="text-xs text-[#6E6F73]">Executives Attended</div>
          <div className="text-sm font-semibold mt-1 truncate">
            {data.crossSiteSummary.executivesInvolved.join(', ') || 'None yet'}
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Cross-Project Leads & Site Visits */}
        <div className="lg:col-span-7 space-y-6">
          <div className="card-surface rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#A02B2D]" />
              Cross-Project Inquiries ({data.leads.length})
            </h2>
            <div className="space-y-3">
              {data.leads.map((l: any) => (
                <div key={l.id} className="p-3.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link
                        href={`/projects/${l.project.id}`}
                        className="font-semibold text-sm text-[#A02B2D] hover:underline"
                      >
                        {l.project.name}
                      </Link>
                      <span className="ml-2 font-mono text-xs text-[#6E6F73]">{l.leadCode}</span>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FBF2F2] text-[#A02B2D]">
                      {PIPELINE_STAGE_LABELS[l.stage as PipelineStage] || l.stage}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#6E6F73]">
                    <span>Source: {l.source.name}</span>
                    <span>Assigned To: {l.assignedTo?.fullName || 'Unassigned'}</span>
                    <span>Interest: {LEAD_PRIORITY_LABELS[l.priority] || l.priority}</span>
                  </div>
                  {l.notesSummary && (
                    <p className="mt-2 text-xs text-[#1D1E22] bg-white p-2 rounded border border-[#EFECE6]">
                      {l.notesSummary}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#B06D19]" />
              Cross-Site Visit History ({data.siteVisits.length})
            </h2>
            {data.siteVisits.length === 0 ? (
              <p className="text-xs text-[#6E6F73]">No site visits recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {data.siteVisits.map((v: any) => (
                  <div key={v.id} className="p-3.5 rounded-lg border border-[#E6E2DA]">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold">{v.project.name}</span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100">
                        {v.status}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-[#6E6F73]">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" /> Attended by {v.attendedBy.fullName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(v.visitedAt || v.scheduledAt).toLocaleString('en-IN')}
                      </span>
                      {v.budgetDiscussed && (
                        <span>Budget: {formatCurrencyINR(v.budgetDiscussed)}</span>
                      )}
                    </div>
                    {v.discussionSummary && (
                      <p className="mt-2 text-xs text-[#1D1E22] bg-[#FDF6EA]/60 p-2.5 rounded">
                        {v.discussionSummary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bookings & Allotments for Customer */}
          <div className="card-surface rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#1E6B4B]" />
                Unit Bookings & Allotments ({data.bookings?.length || 0})
              </h2>
              <Link href="/bookings" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                Open Bookings →
              </Link>
            </div>
            {!data.bookings || data.bookings.length === 0 ? (
              <p className="text-xs text-[#6E6F73]">No flat bookings recorded for this customer yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.bookings.map((b: any) => (
                  <div key={b.id} className="p-3.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span>
                        <span className="font-mono text-[#A02B2D] mr-2">{b.bookingCode}</span>
                        {b.project?.name} • {b.unit?.tower?.name} {b.unit?.unitNumber} ({b.unit?.unitType})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#EEF7F2] text-[#1E6B4B]">{b.status}</span>
                    </div>
                    <div className="flex flex-wrap gap-4 text-[#6E6F73]">
                      <span>Agreement: {b.agreementStatus}</span>
                      <span>PAN: {b.kycPanVerified ? 'Verified' : 'Pending'}</span>
                      <span>Allotment: {b.allotmentIssued ? 'Issued' : 'Pending'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Support Tickets for Customer */}
          <div className="card-surface rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2">
                <LifeBuoy className="w-4 h-4 text-[#A02B2D]" />
                Support Tickets ({data.supportTickets?.length || 0})
              </h2>
              <Link href="/support" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                Helpdesk →
              </Link>
            </div>
            {!data.supportTickets || data.supportTickets.length === 0 ? (
              <p className="text-xs text-[#6E6F73]">No support tickets raised by this customer.</p>
            ) : (
              <div className="space-y-2">
                {data.supportTickets.map((t: any) => (
                  <div key={t.id} className="p-3 rounded-lg border border-[#E6E2DA] text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span>
                        <span className="font-mono text-[#6E6F73] mr-2">{t.ticketCode}</span>
                        {t.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FDF6EA] text-[#9F5D14]">{t.status}</span>
                    </div>
                    <div className="text-[#6E6F73]">{t.project?.name} • {t.priority}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Log Activity + Unified Interaction Timeline */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Log Call / WhatsApp / Email / Note</h2>
            <form onSubmit={handleLogInteraction} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-[#E6E2DA] text-xs bg-white"
                >
                  {data.leads.map((l: any) => (
                    <option key={l.id} value={l.id}>
                      {l.project.name} ({l.leadCode})
                    </option>
                  ))}
                </select>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-[#E6E2DA] text-xs bg-white"
                >
                  <option value="CALL">Call</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="EMAIL">Email</option>
                  <option value="NOTE">Internal Note</option>
                </select>
              </div>
              <input
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
                placeholder="Outcome (e.g. CONNECTED, INTERESTED, CALLBACK)"
                className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
              />
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Enter discussion notes or customer remarks..."
                className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-lg btn-primary text-xs font-semibold"
              >
                Add to Customer Timeline
              </button>
            </form>
          </div>

          <div className="card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Schedule Next Follow-up</h2>
            <form onSubmit={handleScheduleFollowUp} className="space-y-2.5 text-xs">
              <input
                type="datetime-local"
                required
                value={followUpAt}
                onChange={(e) => setFollowUpAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
              />
              <input
                value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
                placeholder="Reminder note (e.g. Share 3BHK payment plan)..."
                className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
              />
              <button type="submit" className="w-full py-2 rounded-lg border border-[#A02B2D] text-[#A02B2D] hover:bg-[#FBF2F2] font-semibold transition">
                Schedule Follow-up
              </button>
            </form>

            {data.followUps?.length > 0 && (
              <div className="pt-3 border-t border-[#EFECE6] space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6F73]">
                  Follow-ups ({data.followUps.length})
                </div>
                {data.followUps.map((f: any) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-[#B06D19]" />
                        <span>{new Date(f.scheduledAt).toLocaleString('en-IN')}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-[#E6E2DA]">
                          {f.status}
                        </span>
                      </div>
                      {f.notes && <div className="text-[#4B4B4D] mt-0.5 truncate">{f.notes}</div>}
                    </div>
                    {(f.status === 'PENDING' || f.status === 'MISSED') && (
                      <button
                        type="button"
                        onClick={() => handleCompleteFollowUp(f.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded btn-primary font-semibold shrink-0"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Done
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-surface rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold">Unified Activity Timeline</h2>
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {data.interactions.map((item: any) => (
                <div key={item.id} className="p-3 rounded-lg border border-[#EFECE6] bg-[#FAF9F6] text-xs">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-[#A02B2D]">
                      {item.channel === 'CALL' && <Phone className="w-3.5 h-3.5" />}
                      {item.channel === 'WHATSAPP' && <MessageSquare className="w-3.5 h-3.5" />}
                      {item.channel === 'EMAIL' && <Mail className="w-3.5 h-3.5" />}
                      {item.channel === 'NOTE' && <FileText className="w-3.5 h-3.5" />}
                      {item.channel} • {item.project.name}
                    </span>
                    <span className="text-[11px] text-[#6E6F73]">
                      {new Date(item.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[#1D1E22]">{item.summary}</p>
                  <div className="mt-1 text-[11px] text-[#6E6F73]">
                    By {item.employee?.fullName || 'System'} {item.outcome ? `• ${item.outcome}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
