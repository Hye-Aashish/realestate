'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Plus, LifeBuoy, Clock, Star, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function SupportHelpdeskPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    projectId: '',
    category: 'SERVICE_REQUEST',
    priority: 'MEDIUM',
    subject: '',
    description: '',
  });

  const [resolveTarget, setResolveTarget] = useState<any>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [csatRating, setCsatRating] = useState(5);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [tRes, pRes, cRes] = await Promise.all([
        apiFetch<any[]>(`/operations/tickets${qs}`),
        apiFetch<any[]>('/projects'),
        apiFetch<any[]>('/crm/customers').catch(() => []),
      ]);
      setTickets(tRes);
      setProjects(pRes);
      setCustomers(cRes);
      if (cRes.length > 0 && !form.customerId) {
        setForm((f) => ({ ...f, customerId: cRes[0].id }));
      }
      if (pRes.length > 0 && !form.projectId) {
        setForm((f) => ({ ...f, projectId: pRes[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load support tickets');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/operations/tickets', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm((f) => ({ ...f, subject: '', description: '' }));
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create ticket');
    }
  };

  const handleStartProgress = async (ticketId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/operations/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      });
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update ticket status');
    }
  };

  const handleResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    setErrorMsg('');
    try {
      await apiFetch(`/operations/tickets/${resolveTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'RESOLVED',
          resolutionNote,
          csatRating: Number(csatRating),
        }),
      });
      setResolveTarget(null);
      setResolutionNote('');
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not resolve ticket');
    }
  };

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1D1E22]">Customer Support & Helpdesk</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Track buyer complaints, document requests, response deadlines, and customer ratings.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Log Support Ticket
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {['', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map((st) => (
          <button
            key={st || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold ${
              statusFilter === st
                ? 'bg-[#A02B2D] text-white'
                : 'bg-white border border-[#E6E2DA] text-[#1D1E22]'
            }`}
          >
            {st ? st.replace('_', ' ') : 'All Tickets'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">Loading support tickets...</div>
      ) : tickets.length === 0 ? (
        <div className="card-surface rounded-xl p-10 text-center text-sm text-[#6E6F73]">
          No support tickets found.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const overdue = t.status !== 'RESOLVED' && t.status !== 'CLOSED' && new Date(t.slaDueAt) < new Date();
            return (
              <div key={t.id} className="card-surface rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E6E2DA] font-semibold">
                        {t.ticketCode}
                      </span>
                      <h2 className="text-base font-semibold">{t.subject}</h2>
                      {overdue && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FBF2F2] text-[#A02B2D] text-[11px] font-semibold">
                          Deadline Overdue
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#6E6F73] mt-1">
                      {t.customer ? (
                        <Link
                          href={`/crm/customers/${t.customer.id}`}
                          className="font-semibold text-[#A02B2D] hover:underline"
                        >
                          {t.customer.fullName}
                        </Link>
                      ) : (
                        <span className="font-semibold">Customer</span>
                      )}{' '}
                      ({t.customer?.primaryPhone || '-'}) •{' '}
                      {t.project ? (
                        <Link href={`/projects/${t.project.id}`} className="hover:underline">
                          {t.project.name}
                        </Link>
                      ) : (
                        <span>Site</span>
                      )}{' '}
                      • {(t.category || 'GENERAL').replace('_', ' ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full bg-[#FDF6EA] text-[#9F5D14] text-xs font-semibold">
                      {t.priority}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        t.status === 'RESOLVED'
                          ? 'bg-[#EEF7F2] text-[#1E6B4B]'
                          : 'bg-[#EEF4FA] text-[#25537B]'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-[#4B4B4D] bg-[#FAF9F6] p-3 rounded-xl border border-[#EFECE6]">
                  {t.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#6E6F73] inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Response Due: {new Date(t.slaDueAt).toLocaleString('en-IN')} • Assigned:{' '}
                    <strong>{t.assignedTo?.fullName || 'Unassigned'}</strong>
                  </span>

                  {t.status === 'RESOLVED' ? (
                    <div className="flex items-center gap-2 text-[#1E6B4B] font-semibold">
                      <Star className="w-4 h-4 fill-[#B06D19] text-[#B06D19]" />
                      <span>
                        Rating: {t.csatRating || 5}/5 — {t.resolutionNote}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      {t.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => handleStartProgress(t.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:border-[#A02B2D] font-semibold"
                        >
                          Start Work
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setResolveTarget(t);
                          setResolutionNote('');
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg btn-primary font-semibold"
                      >
                        Mark Resolved
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Ticket Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <LifeBuoy className="w-4 h-4 text-[#A02B2D]" /> Log Customer Complaint / Request
              </h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer *</label>
                  <select
                    required
                    value={form.customerId}
                    onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {customers.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.customerCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Project *</label>
                  <select
                    required
                    value={form.projectId}
                    onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="COMPLAINT">Complaint</option>
                    <option value="PAYMENT_QUERY">Booking / Allotment Query</option>
                    <option value="DOCUMENT">Agreement / Bank NOC</option>
                    <option value="CONSTRUCTION">Construction Issue</option>
                    <option value="SERVICE_REQUEST">General Request</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="LOW">Low (48h)</option>
                    <option value="MEDIUM">Medium (48h)</option>
                    <option value="HIGH">High (12h)</option>
                    <option value="URGENT">Urgent (4h)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Subject *</label>
                <input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Short summary of issue..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Details *</label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Create Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Ticket Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Resolve {resolveTarget.ticketCode}</h3>
              <button type="button" onClick={() => setResolveTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResolve} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Resolution Note *</label>
                <textarea
                  required
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="How was the customer issue resolved?"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Customer Feedback Rating (1–5)</label>
                <select
                  value={csatRating}
                  onChange={(e) => setCsatRating(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value={5}>5 Stars — Very Happy</option>
                  <option value={4}>4 Stars — Satisfied</option>
                  <option value={3}>3 Stars — Okay</option>
                  <option value={2}>2 Stars — Needs Work</option>
                  <option value={1}>1 Star — Unhappy</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setResolveTarget(null)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Save & Resolve
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
