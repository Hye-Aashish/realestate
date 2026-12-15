'use client';

import React, { Suspense, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus, Receipt, X, CheckCircle2, Ban, IndianRupee } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatCurrencyINR } from '@realestate/shared';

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

  // Create Booking Modal
  const [showCreate, setShowCreate] = useState(() => Boolean(initialUnitId));
  const [bookForm, setBookForm] = useState({
    leadId: '',
    customerId: '',
    projectId: initialProjectId,
    unitId: initialUnitId,
    totalDealAmount: 0,
    bookingAmount: 300000,
    paymentMode: 'NEFT',
    referenceNo: '',
    notes: '',
  });

  // Record Payment Modal
  const [payTarget, setPayTarget] = useState<any>(null);
  const [payForm, setPayForm] = useState({
    milestone: 'Slab Installment',
    amount: 500000,
    paymentMode: 'NEFT',
    referenceNo: '',
    remarks: '',
  });

  // Cancel / Refund Modal
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [deduction, setDeduction] = useState(50000);

  const loadData = useCallback(async () => {
    setLoading(true);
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
            return {
              ...f,
              unitId: matched.id,
              totalDealAmount: Math.round(matched.totalPrice),
            };
          });
        } else {
          setBookForm((f) => ({ ...f, unitId: '', totalDealAmount: 0 }));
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
          totalDealAmount: Number(bookForm.totalDealAmount),
          bookingAmount: Number(bookForm.bookingAmount),
        }),
      });
      setShowCreate(false);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create booking');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setErrorMsg('');
    try {
      await apiFetch(`/bookings/${payTarget.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          ...payForm,
          amount: Number(payForm.amount),
        }),
      });
      setPayTarget(null);
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not record payment');
    }
  };

  const handleUpdateChecklist = async (bk: any, patch: any) => {
    setErrorMsg('');
    try {
      await apiFetch(`/bookings/${bk.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update booking checklist');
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
          deductionAmount: Number(deduction),
        }),
      });
      setCancelTarget(null);
      setCancelReason('');
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not cancel booking');
    }
  };

  const handleProcessRefund = async (refundId: string) => {
    setErrorMsg('');
    try {
      await apiFetch(`/bookings/refunds/${refundId}`, {
        method: 'PATCH',
        body: JSON.stringify({ referenceNo: `REF-${Date.now().toString().slice(-6)}` }),
      });
      loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process refund');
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
          <h1 className="text-2xl font-semibold text-[#1D1E22]">Bookings, Payments & Refunds</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Allocate flats to buyers, collect milestone payments, verify KYC/agreements, or process cancellations.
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
          <option value="COMPLETED">Completed (Full Paid)</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {/* Bookings Cards (Easy to Read on Desktop & Mobile) */}
      {loading ? (
        <div className="py-12 text-center text-sm text-[#6E6F73]">Loading bookings...</div>
      ) : bookings.length === 0 ? (
        <div className="card-surface rounded-xl p-10 text-center text-sm text-[#6E6F73]">
          No bookings match your filters. Click <strong>New Flat Booking</strong> to allocate an available unit.
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((bk) => {
            const balance = Math.max(0, bk.totalDealAmount - bk.paidAmount);
            const pct = bk.totalDealAmount > 0 ? Math.min(100, Math.round((bk.paidAmount / bk.totalDealAmount) * 100)) : 0;
            return (
              <div key={bk.id} className="card-surface rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE6] pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#A02B2D] text-white font-semibold">
                        {bk.bookingCode}
                      </span>
                      <Link
                        href={`/crm/customers/${bk.customer.id}`}
                        className="text-lg font-semibold text-[#A02B2D] hover:underline"
                      >
                        {bk.customer.fullName}
                      </Link>
                      <span className="font-mono text-xs text-[#6E6F73]">{bk.customer.customerCode}</span>
                    </div>
                    <p className="text-sm text-[#6E6F73] mt-1">
                      <Link href={`/projects/${bk.project.id}`} className="font-semibold text-[#1D1E22] hover:underline">
                        {bk.project.name}
                      </Link>{' '}
                      • {bk.unit.tower?.name} • Unit{' '}
                      <strong className="font-mono text-[#1D1E22]">{bk.unit.unitNumber}</strong> ({bk.unit.unitType})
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
                      value={bk.agreementStatus}
                      onChange={(e) => handleUpdateChecklist(bk, { agreementStatus: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold"
                    >
                      <option value="DRAFT">Agreement: Draft</option>
                      <option value="SENT">Agreement: Sent</option>
                      <option value="SIGNED">Agreement: Signed</option>
                      <option value="REGISTERED">Agreement: Registered</option>
                    </select>
                  </div>
                </div>

                {/* Money Progress */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm tabular-nums">
                  <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                    <div className="text-xs text-[#6E6F73]">Total Deal Value</div>
                    <div className="text-base font-bold mt-0.5">{formatCurrencyINR(bk.totalDealAmount)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EEF7F2] border border-[#BBDCCB]">
                    <div className="text-xs text-[#1E6B4B]">Total Paid ({pct}%)</div>
                    <div className="text-base font-bold text-[#1E6B4B] mt-0.5">{formatCurrencyINR(bk.paidAmount)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FDF6EA] border border-[#E7C996]">
                    <div className="text-xs text-[#9F5D14]">Balance Due</div>
                    <div className="text-base font-bold text-[#9F5D14] mt-0.5">{formatCurrencyINR(balance)}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA]">
                    <div className="text-xs text-[#6E6F73]">Token / Receipts</div>
                    <div className="text-base font-bold mt-0.5">{bk.payments.length} Receipt(s)</div>
                  </div>
                </div>

                {/* Document Checklist + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {[
                      { key: 'kycPanVerified', label: 'PAN Verified' },
                      { key: 'kycAadhaarDone', label: 'Aadhaar KYC' },
                      { key: 'allotmentIssued', label: 'Allotment Letter' },
                    ].map((doc) => (
                      <label key={doc.key} className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          disabled={bk.status === 'CANCELLED'}
                          checked={Boolean(bk[doc.key])}
                          onChange={(e) => handleUpdateChecklist(bk, { [doc.key]: e.target.checked })}
                          className="accent-[#1E6B4B] w-4 h-4"
                        />
                        <span>{doc.label}</span>
                      </label>
                    ))}
                  </div>

                  {bk.status !== 'CANCELLED' && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayTarget(bk);
                          setPayForm({
                            milestone: 'Installment',
                            amount: Math.min(500000, balance || 100000),
                            paymentMode: 'NEFT',
                            referenceNo: '',
                            remarks: '',
                          });
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg btn-primary text-xs font-semibold"
                      >
                        <IndianRupee className="w-3.5 h-3.5" /> Record Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCancelTarget(bk);
                          setCancelReason('');
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E8C5C6] text-[#A02B2D] bg-[#FBF2F2] text-xs font-semibold"
                      >
                        <Ban className="w-3.5 h-3.5" /> Cancel Booking
                      </button>
                    </div>
                  )}
                </div>

                {/* Payment Receipts & Refunds History */}
                {bk.payments.length > 0 && (
                  <div className="pt-2 border-t border-[#EFECE6] space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase text-[#6E6F73]">Payment Receipts</div>
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {bk.payments.map((p: any) => (
                        <div key={p.id} className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] text-xs flex items-center justify-between">
                          <div>
                            <div className="font-semibold">{p.milestone}</div>
                            <div className="font-mono text-[10px] text-[#6E6F73]">
                              {p.receiptCode} • {p.paymentMode}
                            </div>
                          </div>
                          <span className="font-bold text-[#1E6B4B] tabular-nums">
                            {formatCurrencyINR(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {bk.refunds?.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#FBF2F2] border border-[#E8C5C6] text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-[#A02B2D]">Cancellation Refund:</strong>{' '}
                      {formatCurrencyINR(bk.refunds[0].refundAmount)} (Deduction:{' '}
                      {formatCurrencyINR(bk.refunds[0].deductionAmount)}) — Reason:{' '}
                      {bk.refunds[0].cancellationReason}
                    </div>
                    {bk.refunds[0].status === 'PENDING' ? (
                      <button
                        type="button"
                        onClick={() => handleProcessRefund(bk.refunds[0].id)}
                        className="px-3 py-1.5 rounded-lg btn-primary font-semibold"
                      >
                        Mark Refund Processed
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E6B4B]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Refund Processed ({bk.refunds[0].referenceNo})
                      </span>
                    )}
                  </div>
                )}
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
                    onChange={(e) => {
                      const u = availableUnits.find((x) => x.id === e.target.value);
                      setBookForm({
                        ...bookForm,
                        unitId: e.target.value,
                        totalDealAmount: u ? Math.round(u.totalPrice) : bookForm.totalDealAmount,
                      });
                    }}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    {availableUnits.length === 0 ? (
                      <option value="">No available units</option>
                    ) : (
                      availableUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.tower?.name} {u.unitNumber} ({u.unitType}) — {formatCurrencyINR(u.totalPrice)}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Final Deal Amount (INR) *</label>
                  <input
                    type="number"
                    required
                    value={bookForm.totalDealAmount}
                    onChange={(e) => setBookForm({ ...bookForm, totalDealAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Booking Token Paid (INR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={bookForm.bookingAmount}
                    onChange={(e) => setBookForm({ ...bookForm, bookingAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Mode</label>
                  <select
                    value={bookForm.paymentMode}
                    onChange={(e) => setBookForm({ ...bookForm, paymentMode: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="NEFT">NEFT / RTGS</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Cheque / UTR No.</label>
                  <input
                    value={bookForm.referenceNo}
                    onChange={(e) => setBookForm({ ...bookForm, referenceNo: e.target.value })}
                    placeholder="Optional reference..."
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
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

      {/* Record Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Record Payment — {payTarget.bookingCode}</h3>
              <button type="button" onClick={() => setPayTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Payment Milestone *</label>
                <input
                  required
                  value={payForm.milestone}
                  onChange={(e) => setPayForm({ ...payForm, milestone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Amount (INR) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mode</label>
                  <select
                    value={payForm.paymentMode}
                    onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                  >
                    <option value="NEFT">NEFT / RTGS</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reference / Cheque No.</label>
                <input
                  value={payForm.referenceNo}
                  onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Issue Receipt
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
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Cancellation Deduction (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={deduction}
                  onChange={(e) => setDeduction(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
                <div className="text-[11px] text-[#1E6B4B] mt-1 font-semibold">
                  Refundable Amount: {formatCurrencyINR(Math.max(0, cancelTarget.paidAmount - deduction))}
                </div>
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
