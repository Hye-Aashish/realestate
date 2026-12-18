'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  X,
  Phone,
  MessageSquare,
  Mail,
  FileText,
  MapPin,
  Clock,
  ExternalLink,
  AlertTriangle,
  UserCheck,
  Send,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatCurrencyINR, LEAD_PRIORITY_LABELS } from '@/shared';

export function LeadHistoryDrawer({
  leadId,
  onClose,
  onUpdated,
}: {
  leadId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const [channel, setChannel] = useState('CALL');
  const [outcome, setOutcome] = useState('CONNECTED');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDetail = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<any>(`/crm/leads/${leadId}`);
      setData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load lead history');
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (!leadId) return null;

  const handleAddConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await apiFetch(`/crm/leads/${leadId}/interactions`, {
        method: 'POST',
        body: JSON.stringify({ channel, outcome, summary: summary.trim() }),
      });
      setSummary('');
      await loadDetail();
      onUpdated?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save conversation note');
    } finally {
      setSaving(false);
    }
  };

  const lead = data?.lead;
  const crossSite = data?.crossSiteCustomer;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]">
      <div className="w-full max-w-xl bg-white h-full border-l border-[#E6E2DA] shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E6E2DA] bg-[#FAF9F6] flex items-start justify-between gap-3 shrink-0">
          {lead ? (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-[#1D1E22]">{lead.customer.fullName}</h2>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#A02B2D] text-white font-semibold">
                  {lead.customer.customerCode}
                </span>
                <span className="font-mono text-xs text-[#6E6F73]">{lead.leadCode}</span>
              </div>
              <div className="text-xs text-[#6E6F73] mt-1 flex flex-wrap items-center gap-3">
                <span>{lead.customer.primaryPhone}</span>
                <span>•</span>
                <span className="font-semibold text-[#1D1E22]">{lead.project.name}</span>
                <span>•</span>
                <span>{lead.source.name}</span>
              </div>
            </div>
          ) : (
            <div className="text-sm font-semibold">Loading Lead History...</div>
          )}

          <div className="flex items-center gap-1.5">
            {lead && (
              <Link
                href={`/crm/customers/${lead.customer.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:border-[#A02B2D] text-xs font-semibold text-[#A02B2D]"
              >
                Full 360° <ExternalLink className="w-3 h-3" />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white border border-transparent hover:border-[#E6E2DA]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable History Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D]">
              {errorMsg}
            </div>
          )}
          {loading ? (
            <div className="py-12 text-center text-sm text-[#6E6F73]">Loading conversation history...</div>
          ) : !lead ? (
            <div className="py-12 text-center text-sm text-[#6E6F73]">Lead details unavailable.</div>
          ) : (
            <>
              {/* Cross-Site Customer History Alert */}
              {crossSite && crossSite.totalProjectsInquired > 1 && (
                <div className="rounded-xl border border-[#B06D19]/35 bg-[#FDF6EA] p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[#8A530F]">
                    <AlertTriangle className="w-4 h-4" />
                    Cross-Site History: Visited {crossSite.totalProjectsInquired} Projects ({crossSite.totalSiteVisits} Site Visits)
                  </div>
                  <div className="text-[#4B4B4D]">
                    Last Attended By: <strong>{crossSite.lastAttendedBy || 'N/A'}</strong> at{' '}
                    <strong>{crossSite.lastProjectVisited || 'N/A'}</strong>
                  </div>
                  {crossSite.previousDiscussions?.length > 0 && (
                    <div className="bg-white/80 p-2 rounded border border-[#B06D19]/20 text-[#1D1E22]">
                      {crossSite.previousDiscussions[0].summary}
                    </div>
                  )}
                </div>
              )}

              {/* Lead Brief */}
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Assigned To</div>
                  <div className="font-semibold mt-0.5 truncate">
                    {lead.assignedTo?.fullName || 'Unassigned'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Config / Budget</div>
                  <div className="font-semibold mt-0.5 tabular-nums truncate">
                    {lead.preferredUnitType || 'Any'} •{' '}
                    {lead.budgetMax ? formatCurrencyINR(lead.budgetMax) : 'TBD'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Stage / Interest</div>
                  <div className="font-semibold mt-0.5 text-[#A02B2D]">
                    {lead.stage} • {LEAD_PRIORITY_LABELS[lead.priority] || lead.priority}
                  </div>
                </div>
              </div>

              {/* Add Conversation / Discussion Form (Any Agent) */}
              <div className="rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] p-4 space-y-3">
                <div className="text-xs font-semibold text-[#1D1E22]">
                  Add Conversation / What Was Discussed
                </div>
                <form onSubmit={handleAddConversation} className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={channel}
                      onChange={(e) => setChannel(e.target.value)}
                      className="px-2.5 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                    >
                      <option value="CALL">Phone Call</option>
                      <option value="WHATSAPP">WhatsApp Chat</option>
                      <option value="EMAIL">Email</option>
                      <option value="SITE_VISIT">Site Visit Note</option>
                      <option value="NOTE">Internal Remark</option>
                    </select>
                    <input
                      value={outcome}
                      onChange={(e) => setOutcome(e.target.value)}
                      placeholder="Outcome (CONNECTED, INTERESTED...)"
                      className="px-2.5 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Write what the customer discussed, objections, unit preference, next steps..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-primary font-semibold disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Discussion Note'}
                  </button>
                </form>
              </div>

              {/* Conversation & Discussion Timeline */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6E6F73]">
                  All Conversations & Discussions ({crossSite?.recentInteractions?.length || lead.interactions.length})
                </h3>
                {(crossSite?.recentInteractions?.length ? crossSite.recentInteractions : lead.interactions).length === 0 ? (
                  <p className="text-xs text-[#6E6F73] py-2">No conversations logged yet.</p>
                ) : (
                  (crossSite?.recentInteractions?.length ? crossSite.recentInteractions : lead.interactions).map(
                    (item: any) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-lg border border-[#E6E2DA] bg-white text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span className="inline-flex items-center gap-1.5 text-[#A02B2D]">
                            {item.channel === 'CALL' && <Phone className="w-3.5 h-3.5" />}
                            {item.channel === 'WHATSAPP' && <MessageSquare className="w-3.5 h-3.5" />}
                            {item.channel === 'EMAIL' && <Mail className="w-3.5 h-3.5" />}
                            {item.channel === 'SITE_VISIT' && <MapPin className="w-3.5 h-3.5" />}
                            {item.channel === 'NOTE' && <FileText className="w-3.5 h-3.5" />}
                            {item.channel} • {item.project?.name || lead.project.name}
                          </span>
                          <span className="text-[11px] text-[#6E6F73]">
                            {new Date(item.createdAt).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <p className="text-[#1D1E22]">{item.summary}</p>
                        <div className="text-[11px] text-[#6E6F73] flex items-center gap-1.5">
                          <UserCheck className="w-3 h-3" />
                          <span>{item.employee?.fullName || 'System'}</span>
                          {item.outcome && <span>• {item.outcome}</span>}
                        </div>
                      </div>
                    ),
                  )
                )}
              </div>

              {/* Site Visits & Stage History */}
              {lead.siteVisits?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6E6F73]">
                    Site Visits ({lead.siteVisits.length})
                  </h3>
                  {lead.siteVisits.map((v: any) => (
                    <div key={v.id} className="p-3 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{v.project.name} ({v.status})</span>
                        <span>{new Date(v.visitedAt || v.scheduledAt).toLocaleDateString('en-IN')}</span>
                      </div>
                      <div className="text-[#6E6F73] mt-0.5">Attended by {v.attendedBy.fullName}</div>
                      {v.discussionSummary && <p className="mt-1 text-[#1D1E22]">{v.discussionSummary}</p>}
                    </div>
                  ))}
                </div>
              )}

              {lead.stageHistories?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6E6F73]">
                    Pipeline Stage History
                  </h3>
                  <div className="space-y-1.5">
                    {lead.stageHistories.map((sh: any) => (
                      <div key={sh.id} className="flex items-center justify-between text-[11px] py-1.5 border-b border-[#EFECE6]">
                        <div>
                          <span className="font-semibold">{sh.fromStage || 'START'} → {sh.toStage}</span>
                          {sh.changedBy?.fullName && (
                            <span className="text-[#6E6F73]"> by {sh.changedBy.fullName}</span>
                          )}
                        </div>
                        <span className="text-[#6E6F73] inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(sh.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
