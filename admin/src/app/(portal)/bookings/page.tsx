'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus, Receipt, X, CheckCircle2, Ban, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';

function BookingsContent() {
  const searchParams = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';
  const initialUnitId = searchParams.get('unitId') || '';

  const [bookings, setBookings] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [availableUnits, setAvailableUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [projectId, setProjectId] = useState(initialProjectId);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Booking Modal
  const [showCreate, setShowCreate] = useState(() => Boolean(initialUnitId));
  const [bookForm, setBookForm] = useState({
    leadId: '',
    customerId: '',
    projectId: initialProjectId,
    unitId: initialUnitId,
    notes: '',
  });

  // Per-card draft edits (batch save without reloading page on every click)
  const [drafts, setDrafts] = useState<Record<string, Record<string, any>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const qs = new URLSearchParams();
      if (projectId) qs.set('projectId', projectId);
      if (statusFilter) qs.set('status', statusFilter);

      const [bkRes, projRes, leadsRes, custRes] = await Promise.all([
        apiFetch<any[]>(`/bookings?${qs.toString()}`),
        apiFetch<any[]>('/projects'),
        apiFetch<any[]>('/crm/leads'),
        apiFetch<any[]>('/crm/customers').catch(() => []),
      ]);
      setBookings(bkRes);
      setProjects(projRes);
      setLeads(leadsRes);
      setCustomers(custRes);
      if (projRes.length > 0 && !bookForm.projectId) {
        setBookForm((f) => ({ ...f, projectId: projRes[0].id }));
      }
      if (custRes.length > 0 && !bookForm.customerId) {
        setBookForm((f) => ({ ...f, customerId: custRes[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [projectId, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!bookForm.projectId) return;
    apiFetch<any[]>(`/projects/units/inventory?projectId=${bookForm.projectId}&status=AVAILABLE`)
      .then((units) => {
        setAvailableUnits(units);
        if (units.length > 0) {
          setBookForm((f) => {
            const matched = units.find((u) => u.id === f.unitId) || units[0];
            return { ...f, unitId: matched.id };
          });
        } else {
          setBookForm((f) => ({ ...f, unitId: '' }));
        }
      })
      .catch(() => setAvailableUnits([]));
  }, [bookForm.projectId]);

  const handleSelectLead = (leadId: string) => {
    if (!leadId) {
      setBookForm((f) => ({ ...f, leadId: '' }));
      return;
    }
    const found = leads.find((l) => l.id === leadId);
    if (found) {
      setBookForm((f) => ({
        ...f,
        leadId: found.id,
        customerId: found.customer.id,
        projectId: found.project.id,
      }));
    }
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          ...bookForm,
          leadId: bookForm.leadId || undefined,
        }),
      });
      setShowCreate(false);
      setBookForm((f) => ({ ...f, notes: '' }));
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create booking');
    }
  };

  const setDraftField = (bk: any, key: string, value: any) => {
    setSavedId((prev) => (prev === bk.id ? null : prev));
    setDrafts((prev) => {
      const current = { ...(prev[bk.id] || {}) };
      if (bk[key] === value) {
        delete current[key];
      } else {
        current[key] = value;
      }
      if (Object.keys(current).length === 0) {
        const next = { ...prev };
        delete next[bk.id];
        return next;
      }
      return { ...prev, [bk.id]: current };
    });
  };

  const handleSaveBookingChanges = async (bk: any, extraPatch?: Record<string, any>) => {
    const patch = { ...(drafts[bk.id] || {}), ...(extraPatch || {}) };
    if (Object.keys(patch).length === 0) return;
    setErrorMsg('');
    setSavingId(bk.id);
    try {
      const updated = await apiFetch<any>(`/bookings/${bk.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setBookings((prev) =>
        prev.map((item) => (item.id === bk.id ? { ...item, ...updated } : item)),
      );
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[bk.id];
        return next;
      });
      setSavedId(bk.id);
      setTimeout(() => setSavedId((prev) => (prev === bk.id ? null : prev)), 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update booking');
    } finally {
      setSavingId(null);
    }
  };

  const handleCancelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setErrorMsg('');
    try {
      await apiFetch(`/bookings/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          cancellationReason: cancelReason,
        }),
      });
      setCancelTarget(null);
      setCancelReason('');
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not cancel booking');
    }
  };

  const visibleBookings = bookings.filter((bk) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (bk.bookingCode || '').toLowerCase().includes(q) ||
      (bk.customer?.fullName || '').toLowerCase().includes(q) ||
      (bk.customer?.primaryPhone || '').toLowerCase().includes(q) ||
      (bk.project?.name || '').toLowerCase().includes(q) ||
      (bk.unit?.unitNumber || '').toLowerCase().includes(q)
    );
  });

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
          <h1 className="text-2xl font-semibold text-[#1D1E22]">
            Bookings &amp; Allotments ({visibleBookings.length})
          </h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Allocate flats &amp; plots to buyers, verify KYC &amp; agreements, issue allotment letters, or manage cancellations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (leads.length > 0 && !bookForm.customerId) {
              handleSelectLead(leads[0].id);
            }
            setShowCreate(true);
          }}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          New Flat Booking
        </button>
      </div>

      {/* Filters */}
      <div className="card-surface rounded-xl p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6E6F73] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search booking code, customer, phone, unit, or site..."
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-sm outline-none focus:border-[#A02B2D]"
          />
        </div>

        <select
          value={projectId}
          onChange={(e) => setProjectId(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-sm"
        >
          <option value="">All Sites</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[40px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-sm"
        >
          <option value="">All Booking Statuses</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="COMPLETED">Completed (Handover Done)</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Bookings Cards */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">Loading bookings...</div>
      ) : visibleBookings.length === 0 ? (
        <div className="card-surface rounded-xl p-10 text-center text-sm text-[#6E6F73]">
          No bookings match your filters. Click <strong>New Flat Booking</strong> to allocate an available unit.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleBookings.map((bk) => {
            const cardDraft = drafts[bk.id] || {};
            const hasChanges = Object.keys(cardDraft).length > 0;
            const effective = { ...bk, ...cardDraft };

            return (
            <div key={bk.id} className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE6] pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#A02B2D] text-white font-semibold">
                      {bk.bookingCode}
                    </span>
                    {bk.customer ? (
                      <>
                        <Link
                          href={`/crm/customers/${bk.customer.id}`}
                          className="text-lg font-semibold text-[#A02B2D] hover:underline"
                        >
                          {bk.customer.fullName}
                        </Link>
                        <span className="font-mono text-xs text-[#6E6F73]">{bk.customer.customerCode}</span>
                      </>
                    ) : (
                      <span className="text-lg font-semibold text-[#1D1E22]">Unassigned Buyer</span>
                    )}
                  </div>
                  <p className="text-sm text-[#6E6F73] mt-1">
                    {bk.project ? (
                      <Link href={`/projects/${bk.project.id}`} className="font-semibold text-[#1D1E22] hover:underline">
                        {bk.project.name}
                      </Link>
                    ) : (
                      <span className="font-semibold text-[#1D1E22]">Project</span>
                    )}{' '}
                    • {bk.unit?.tower?.name} • Unit{' '}
                    <strong className="font-mono text-[#1D1E22]">{bk.unit?.unitNumber}</strong> ({bk.unit?.unitType})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      bk.status === 'COMPLETED'
                        ? 'bg-[#EEF7F2] text-[#1E6B4B]'
                        : bk.status === 'CANCELLED'
                        ? 'bg-[#F1F0ED] text-[#5B5C60]'
                        : 'bg-[#EEF4FA] text-[#25537B]'
                    }`}
                  >
                    {bk.status}
                  </span>

                  <select
                    disabled={bk.status === 'CANCELLED'}
                    value={effective.agreementStatus}
                    onChange={(e) => setDraftField(bk, 'agreementStatus', e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold"
                  >
                    <option value="DRAFT">Agreement: Draft</option>
                    <option value="SENT">Agreement: Sent</option>
                    <option value="SIGNED">Agreement: Signed</option>
                    <option value="REGISTERED">Agreement: Registered</option>
                  </select>
                </div>
              </div>

              {/* Allocation & Timeline Info */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Booking Date</div>
                  <div className="font-semibold mt-0.5">
                    {new Date(bk.bookingDate || bk.createdAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Allocated Floor</div>
                  <div className="font-semibold mt-0.5">Floor {bk.unit?.floorNumber ?? '-'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Handled By</div>
                  <div className="font-semibold mt-0.5">{bk.executive?.fullName || 'Team'}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                  <div className="text-[#6E6F73]">Phone</div>
                  <div className="font-semibold mt-0.5">{bk.customer?.primaryPhone || '-'}</div>
                </div>
              </div>

              {bk.notes && (
                <div className="text-xs text-[#4B4B4D] bg-[#FAF9F6] p-3 rounded-xl border border-[#EFECE6]">
                  {bk.notes}
                </div>
              )}

              {/* Document & Agreement Checklist + Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  {[
                    { key: 'kycPanVerified', label: 'PAN Verified' },
                    { key: 'kycAadhaarDone', label: 'Aadhaar KYC' },
                    { key: 'allotmentIssued', label: 'Allotment Letter' },
                    { key: 'clientAgreementDone', label: 'Client Agreement' },
                    { key: 'withoutPossessionAgreementDone', label: 'Without Possession Agreement' },
                  ].map((doc) => (
                    <label key={doc.key} className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        disabled={bk.status === 'CANCELLED'}
                        checked={Boolean(effective[doc.key])}
                        onChange={(e) => setDraftField(bk, doc.key, e.target.checked)}
                        className="accent-[#1E6B4B] w-4 h-4"
                      />
                      <span>{doc.label}</span>
                    </label>
                  ))}
                </div>

                {bk.status !== 'CANCELLED' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {savedId === bk.id && !hasChanges && (
                      <span className="text-xs font-semibold text-[#1E6B4B] px-2">
                        ✓ Saved
                      </span>
                    )}
                    {hasChanges && (
                      <>
                        <span className="px-2 py-1 rounded bg-[#FDF6EA] border border-[#E7C996] text-[11px] font-semibold text-[#9F5D14]">
                          Unsaved changes
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDrafts((prev) => {
                              const next = { ...prev };
                              delete next[bk.id];
                              return next;
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E6E2DA] text-xs font-semibold text-[#6E6F73] hover:bg-[#FAF9F6]"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          disabled={savingId === bk.id}
                          onClick={() => handleSaveBookingChanges(bk)}
                          className="min-h-[38px] px-4 py-1.5 rounded-lg btn-primary text-xs font-semibold disabled:opacity-50"
                        >
                          {savingId === bk.id ? 'Saving...' : 'Save Changes'}
                        </button>
                      </>
                    )}
                    {bk.status !== 'COMPLETED' && (
                      <button
                        type="button"
                        disabled={savingId === bk.id}
                        onClick={() => handleSaveBookingChanges(bk, { status: 'COMPLETED' })}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EEF7F2] border border-[#BBDCCB] text-[#1E6B4B] text-xs font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Handover Complete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTarget(bk);
                        setCancelReason('');
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8C5C6] text-[#A02B2D] bg-[#FBF2F2] text-xs font-semibold"
                    >
                      <Ban className="w-3.5 h-3.5" /> Cancel Booking
                    </button>
                  </div>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Create Booking Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#A02B2D]" /> New Flat Booking & Allocation
              </h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Customer *</label>
                  <select
                    required
                    value={bookForm.customerId}
                    onChange={(e) => setBookForm({ ...bookForm, customerId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {(customers.length > 0
                      ? customers
                      : Array.from(new Map(leads.map((l) => [l.customer.id, l.customer])).values())
                    ).map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.primaryPhone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Link CRM Lead (Optional)</label>
                  <select
                    value={bookForm.leadId}
                    onChange={(e) => handleSelectLead(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="">Direct / No Lead Link</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.customer.fullName} — {l.project.name} ({l.leadCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Project *</label>
                  <select
                    required
                    value={bookForm.projectId}
                    onChange={(e) => setBookForm({ ...bookForm, projectId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Available Unit *</label>
                  <select
                    required
                    value={bookForm.unitId}
                    onChange={(e) => setBookForm({ ...bookForm, unitId: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {availableUnits.length === 0 ? (
                      <option value="">No available units</option>
                    ) : (
                      availableUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.tower?.name} {u.unitNumber} ({u.unitType})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Allocation / Agreement Notes</label>
                <textarea
                  rows={2}
                  value={bookForm.notes}
                  onChange={(e) => setBookForm({ ...bookForm, notes: e.target.value })}
                  placeholder="Optional remarks, parking preference, loan bank..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" disabled={!bookForm.unitId} className="px-4 py-2 rounded-lg btn-primary font-semibold disabled:opacity-50">
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Booking Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold text-[#A02B2D]">Cancel Booking — {cancelTarget.bookingCode}</h3>
              <button type="button" onClick={() => setCancelTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCancelBooking} className="space-y-3 text-xs">
              <p className="text-[#6E6F73]">
                Unit <strong>{cancelTarget.unit.unitNumber}</strong> will automatically become <strong>AVAILABLE</strong> again.
              </p>
              <div>
                <label className="block font-semibold mb-1">Cancellation Reason *</label>
                <textarea
                  required
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Keep Booking
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Confirm Cancellation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BookingsPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#6E6F73]">Loading bookings...</div>}>
      <BookingsContent />
    </Suspense>
  );
}
