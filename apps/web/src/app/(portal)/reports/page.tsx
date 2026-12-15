'use client';

import React, { useEffect, useState } from 'react';
import { Printer, FileBarChart2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function ReportsCenterPage() {
  const [reports, setReports] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [projectId, setProjectId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTab, setActiveTab] = useState<
    'funnel' | 'sources' | 'sites' | 'bookings' | 'employees' | 'lost'
  >('funnel');

  useEffect(() => {
    apiFetch<any[]>('/projects').then(setProjects).catch(() => {});
  }, []);

  useEffect(() => {
    setErrorMsg('');
    const qs = projectId ? `?projectId=${projectId}` : '';
    apiFetch<any>(`/operations/reports${qs}`)
      .then(setReports)
      .catch((err: any) => setErrorMsg(err?.message || 'Failed to generate reports'));
  }, [projectId]);

  if (errorMsg) {
    return <div className="py-12 text-center text-sm text-[#A02B2D]">{errorMsg}</div>;
  }

  if (!reports) {
    return <div className="py-12 text-center text-sm text-[#6E6F73]">Generating reports...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#1D1E22]">Reports & Summary Center</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Clean printable reports for Management — Sales Funnel, Lead Sources, Bookings & KYC Status, Sites, and Staff.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="min-h-[42px] px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-sm"
          >
            <option value="">All Sites Combined</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl btn-primary text-sm font-semibold"
          >
            <Printer className="w-4 h-4" /> Print / Save PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'funnel', label: 'Sales Funnel' },
          { id: 'sources', label: 'Lead Source ROI' },
          { id: 'bookings', label: 'Bookings & KYC Status' },
          { id: 'sites', label: 'Site-wise Summary' },
          { id: 'employees', label: 'Staff Performance' },
          { id: 'lost', label: 'Lost Lead Reasons' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as any)}
            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
              activeTab === t.id
                ? 'bg-[#A02B2D] text-white'
                : 'bg-white border border-[#E6E2DA] text-[#1D1E22]'
            }`}
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'funnel' && (
        <div className="card-surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-semibold">Sales Funnel Breakdown</h2>
          <div className="space-y-2.5">
            {reports.funnelReport.map((row: any) => {
              const max = Math.max(1, ...reports.funnelReport.map((r: any) => r.count));
              const w = Math.round((row.count / max) * 100);
              return (
                <div key={row.code} className="flex items-center gap-3 text-sm">
                  <div className="w-40 font-medium truncate">
                    #{row.order} {row.stage}
                  </div>
                  <div className="flex-1 h-7 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden">
                    <div
                      className="h-full bg-[#A02B2D] rounded-lg transition-all"
                      style={{ width: `${w}%` }}
                    />
                  </div>
                  <div className="w-12 text-right font-bold tabular-nums">{row.count}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'sources' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-xs uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Lead Source</th>
                <th className="py-3 px-4">Total Leads</th>
                <th className="py-3 px-4">Won / Booked</th>
                <th className="py-3 px-4">Lost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] tabular-nums">
              {reports.leadSourceReport.map((r: any) => (
                <tr key={r.source}>
                  <td className="py-3 px-4 font-semibold">{r.source}</td>
                  <td className="py-3 px-4">{r.total}</td>
                  <td className="py-3 px-4 text-[#1E6B4B] font-semibold">{r.won}</td>
                  <td className="py-3 px-4 text-[#6E6F73]">{r.lost}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'bookings' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-[#FAF9F6] text-xs uppercase text-[#6E6F73]">
                  <th className="py-3 px-4">Booking</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Project & Unit</th>
                  <th className="py-3 px-4">Agreement</th>
                  <th className="py-3 px-4">KYC / Allotment</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {reports.bookingStatusReport.map((r: any) => (
                  <tr key={r.bookingCode}>
                    <td className="py-3 px-4 font-mono text-xs font-semibold">{r.bookingCode}</td>
                    <td className="py-3 px-4 font-semibold">{r.customerName}</td>
                    <td className="py-3 px-4">
                      {r.projectName} ({r.unitNumber})
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">{r.agreementStatus}</td>
                    <td className="py-3 px-4 text-xs">
                      PAN: {r.kycPanVerified ? 'Yes' : 'No'} • Aadhaar: {r.kycAadhaarDone ? 'Yes' : 'No'} •
                      Allotment: {r.allotmentIssued ? 'Issued' : 'Pending'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#1E6B4B]">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sites' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-[#FAF9F6] text-xs uppercase text-[#6E6F73]">
                  <th className="py-3 px-4">Site</th>
                  <th className="py-3 px-4">Leads</th>
                  <th className="py-3 px-4">Visits</th>
                  <th className="py-3 px-4">Bookings</th>
                  <th className="py-3 px-4">Available Units</th>
                  <th className="py-3 px-4">Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] tabular-nums">
                {reports.siteWiseReport.map((s: any) => (
                  <tr key={s.projectId}>
                    <td className="py-3 px-4 font-semibold">{s.name}</td>
                    <td className="py-3 px-4">{s.leads}</td>
                    <td className="py-3 px-4">{s.visits}</td>
                    <td className="py-3 px-4 font-semibold text-[#1E6B4B]">{s.bookings}</td>
                    <td className="py-3 px-4">{s.availableUnits} / {s.totalUnits}</td>
                    <td className="py-3 px-4 font-semibold text-[#A02B2D]">{s.conversionRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'employees' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-xs uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Leads</th>
                <th className="py-3 px-4">Calls / Notes</th>
                <th className="py-3 px-4">Visits</th>
                <th className="py-3 px-4">Bookings</th>
                <th className="py-3 px-4">Conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] tabular-nums">
              {reports.employeeReport.map((e: any) => (
                <tr key={e.employeeId}>
                  <td className="py-3 px-4 font-semibold">{e.fullName}</td>
                  <td className="py-3 px-4">{e.leadsAssigned}</td>
                  <td className="py-3 px-4">{e.interactions}</td>
                  <td className="py-3 px-4">{e.siteVisits}</td>
                  <td className="py-3 px-4 font-semibold text-[#1E6B4B]">{e.bookings}</td>
                  <td className="py-3 px-4 font-semibold text-[#A02B2D]">{e.conversionRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'lost' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-xs uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Lead</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Lost Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {reports.lostLeadReport.map((l: any) => (
                <tr key={l.leadCode}>
                  <td className="py-3 px-4 font-mono text-xs">{l.leadCode}</td>
                  <td className="py-3 px-4 font-semibold">{l.customerName}</td>
                  <td className="py-3 px-4">{l.projectName}</td>
                  <td className="py-3 px-4 text-[#A02B2D]">{l.lostReason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
