'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Building2,
  Receipt,
  IndianRupee,
  TrendingUp,
  MapPin,
  Clock,
  Plus,
  FileBarChart2,
  AlertTriangle,
  HardHat,
  LifeBuoy,
  Phone,
  MessageSquare,
  Calendar,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatCurrencyINR } from '@realestate/shared';

function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerValue: string | number;
  centerLabel: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="#EFECE6" strokeWidth="18" />
          {total > 0 &&
            segments.map((seg) => {
              const dash = (seg.value / total) * c;
              const currentOffset = offset;
              offset += dash;
              if (seg.value === 0) return null;
              return (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-currentOffset}
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold text-[#1D1E22] tabular-nums">{centerValue}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6F73]">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2 text-xs tabular-nums">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="font-medium text-[#1D1E22]">{seg.label}</span>
              </div>
              <div className="font-semibold text-[#4B4B4D]">
                {seg.value} <span className="text-[#6E6F73] font-normal">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ManagementDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<'overall' | 'sites' | 'employees'>('overall');

  useEffect(() => {
    apiFetch<any>('/operations/dashboards')
      .then(setData)
      .catch((err: any) => setErrorMsg(err?.message || 'Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="py-16 text-center text-base text-[#6E6F73]">
        Loading Executive Dashboard...
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="py-16 text-center text-sm text-[#A02B2D]">
        {errorMsg || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const o = data.overall;
  const maxFunnelCount = Math.max(1, ...(data.funnelBreakdown || []).map((f: any) => f.count));
  const maxSourceCount = Math.max(1, ...(data.sourceBreakdown || []).map((s: any) => s.total));
  const maxSiteLeads = Math.max(1, ...(data.siteWise || []).map((s: any) => s.leads));

  return (
    <div className="space-y-6">
      {/* Header + Quick Action Buttons */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-[#1D1E22]">
            Admin Executive Dashboard
          </h1>
          <p className="text-sm text-[#6E6F73] mt-1">
            Complete live view of {o.totalSites} sites, {o.totalUnits} flats, bookings, payments, construction, and staff.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/crm/leads"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl btn-primary text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add / View Leads
          </Link>
          <Link
            href="/bookings"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6E2DA] hover:border-[#A02B2D] text-sm font-semibold text-[#1D1E22]"
          >
            <Receipt className="w-4 h-4 text-[#A02B2D]" />
            Bookings
          </Link>
          <Link
            href="/reports"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E6E2DA] hover:border-[#A02B2D] text-sm font-semibold text-[#1D1E22]"
          >
            <FileBarChart2 className="w-4 h-4 text-[#A02B2D]" />
            Reports
          </Link>
        </div>
      </div>

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-[#E6E2DA] w-fit">
        {[
          { id: 'overall', label: '1. Full Graphical Overview' },
          { id: 'sites', label: `2. All ${data.siteWise.length} Sites Comparison` },
          { id: 'employees', label: `3. Staff Performance (${data.employeeWise.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as any)}
            className={`min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-[#A02B2D] text-white'
                : 'text-[#4B4B4D] hover:bg-[#F8F6F2]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overall' && (
        <div className="space-y-6">
          {/* Row 1: 4 Big Graphical KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
            <div className="card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#6E6F73]">
                <span>Revenue & Collections</span>
                <IndianRupee className="w-4 h-4 text-[#A02B2D]" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#1D1E22]">{formatCurrencyINR(o.totalDealValue)}</div>
                <div className="text-xs text-[#1E6B4B] font-semibold mt-0.5">
                  Collected: {formatCurrencyINR(o.totalCollected)} ({o.collectionPercent}%)
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full bg-[#1E6B4B] rounded-full"
                  style={{ width: `${o.collectionPercent}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E6F73] flex justify-between">
                <span>{o.totalBookings} Active Bookings</span>
                <span>Due: {formatCurrencyINR(o.totalOutstanding)}</span>
              </div>
            </div>

            <div className="card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#6E6F73]">
                <span>Leads & Cross-Site</span>
                <Users className="w-4 h-4 text-[#25537B]" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#1D1E22]">{o.totalLeads} Leads</div>
                <div className="text-xs text-[#B06D19] font-semibold mt-0.5">
                  {o.repeatSiteVisits} Cross-Site Repeat Buyers
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-[#EFECE6] overflow-hidden flex">
                <div
                  className="h-full bg-[#25537B]"
                  style={{ width: `${o.totalLeads ? (o.activeLeads / o.totalLeads) * 100 : 0}%` }}
                />
                <div
                  className="h-full bg-[#1E6B4B]"
                  style={{ width: `${o.totalLeads ? (o.wonLeads / o.totalLeads) * 100 : 0}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E6F73] flex justify-between">
                <span>Active: {o.activeLeads}</span>
                <span>Won: {o.wonLeads} • Lost: {o.lostLeads}</span>
              </div>
            </div>

            <div className="card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#6E6F73]">
                <span>Flats & Unit Inventory</span>
                <Building2 className="w-4 h-4 text-[#1E6B4B]" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#1D1E22]">{o.totalUnits} Units</div>
                <div className="text-xs text-[#1E6B4B] font-semibold mt-0.5">
                  {o.availableUnits} Ready / Available Across {o.totalSites} Sites
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-[#EFECE6] overflow-hidden flex">
                <div
                  className="h-full bg-[#1E6B4B]"
                  style={{ width: `${o.totalUnits ? (o.availableUnits / o.totalUnits) * 100 : 0}%` }}
                />
                <div
                  className="h-full bg-[#B06D19]"
                  style={{ width: `${o.totalUnits ? (o.reservedUnits / o.totalUnits) * 100 : 0}%` }}
                />
                <div
                  className="h-full bg-[#25537B]"
                  style={{ width: `${o.totalUnits ? (o.bookedUnits / o.totalUnits) * 100 : 0}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E6F73] flex justify-between">
                <span>Reserved: {o.reservedUnits}</span>
                <span>Booked/Sold: {o.bookedOrSoldUnits}</span>
              </div>
            </div>

            <div className="card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-[#6E6F73]">
                <span>Site Ops & Support</span>
                <HardHat className="w-4 h-4 text-[#B06D19]" />
              </div>
              <div>
                <div className="text-2xl font-bold text-[#1D1E22]">{o.totalVisits} Site Visits</div>
                <div className="text-xs text-[#A02B2D] font-semibold mt-0.5">
                  {o.overdueFollowUps} Overdue Follow-ups • {o.openTickets} Open Tickets
                </div>
              </div>
              <div className="w-full h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full bg-[#A02B2D] rounded-full"
                  style={{ width: `${o.avgConstructionPercent}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E6F73] flex justify-between">
                <span>Avg Construction: {o.avgConstructionPercent}%</span>
                <span>Conv: {o.conversionRate}%</span>
              </div>
            </div>
          </div>

          {/* Row 2: Graphical Charts — Donut Inventory + 10-Stage Sales Funnel */}
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-5">
              <div className="card-surface rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Inventory Breakdown ({o.totalSites} Sites)</h2>
                  <Link href="/projects" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                    View Sites →
                  </Link>
                </div>
                <DonutChart
                  centerValue={o.totalUnits}
                  centerLabel="Total Units"
                  segments={[
                    { label: 'Available', value: o.availableUnits, color: '#1E6B4B' },
                    { label: 'Reserved', value: o.reservedUnits, color: '#B06D19' },
                    { label: 'Booked', value: o.bookedUnits, color: '#25537B' },
                    { label: 'Sold', value: o.soldUnits, color: '#6E6F73' },
                  ]}
                />
              </div>

              <div className="card-surface rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Payment Collection Ratio</h2>
                  <Link href="/bookings" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                    Bookings →
                  </Link>
                </div>
                <DonutChart
                  centerValue={`${o.collectionPercent}%`}
                  centerLabel="Collected"
                  segments={[
                    { label: `Collected (${formatCurrencyINR(o.totalCollected)})`, value: o.totalCollected, color: '#1E6B4B' },
                    { label: `Pending (${formatCurrencyINR(o.totalOutstanding)})`, value: o.totalOutstanding, color: '#E6E2DA' },
                  ]}
                />
              </div>
            </div>

            {/* Graphical Pipeline Funnel */}
            <div className="lg:col-span-7 card-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold">Sales Pipeline Funnel (Live Stages)</h2>
                  <p className="text-xs text-[#6E6F73]">Lead distribution across all active stages</p>
                </div>
                <Link href="/crm/pipeline" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  Open Drag & Drop Board →
                </Link>
              </div>

              <div className="space-y-2.5">
                {data.funnelBreakdown.map((st: any) => {
                  const widthPct = Math.max(4, Math.round((st.count / maxFunnelCount) * 100));
                  return (
                    <div key={st.code} className="flex items-center gap-3 text-xs">
                      <div className="w-36 sm:w-44 font-semibold text-[#1D1E22] truncate">
                        <span className="font-mono text-[#6E6F73] mr-1">#{st.order}</span>
                        {st.name}
                      </div>
                      <div className="flex-1 h-6 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden flex items-center">
                        <div
                          className="h-full rounded-md transition-all"
                          style={{
                            width: st.count > 0 ? `${widthPct}%` : '0%',
                            backgroundColor: st.color || '#A02B2D',
                          }}
                        />
                      </div>
                      <div className="w-16 text-right font-bold tabular-nums text-[#1D1E22]">
                        {st.count} <span className="font-normal text-[#6E6F73]">({st.percent}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 3: Lead Source Chart + Top Sites Bar Chart + Construction Progress */}
          <div className="grid lg:grid-cols-3 gap-5">
            {/* Lead Sources */}
            <div className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Leads by Source</h2>
                <Link href="/reports" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  Source ROI →
                </Link>
              </div>
              <div className="space-y-3 text-xs">
                {data.sourceBreakdown.length === 0 ? (
                  <p className="text-[#6E6F73]">No lead sources recorded yet.</p>
                ) : (
                  data.sourceBreakdown.map((src: any) => (
                    <div key={src.name} className="space-y-1">
                      <div className="flex justify-between font-medium">
                        <span>{src.name}</span>
                        <span className="tabular-nums font-semibold">
                          {src.total} leads {src.hot > 0 && <span className="text-[#A02B2D]">({src.hot} Hot)</span>}
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden">
                        <div
                          className="h-full bg-[#25537B] rounded-full"
                          style={{ width: `${Math.round((src.total / maxSourceCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Top Sites Graphical Comparison */}
            <div className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Top Active Projects</h2>
                <button
                  type="button"
                  onClick={() => setTab('sites')}
                  className="text-xs font-semibold text-[#A02B2D] hover:underline"
                >
                  Compare All →
                </button>
              </div>
              <div className="space-y-3 text-xs">
                {[...data.siteWise]
                  .sort((a: any, b: any) => b.leads - a.leads)
                  .slice(0, 6)
                  .map((s: any) => (
                    <div key={s.projectId} className="space-y-1">
                      <div className="flex justify-between font-medium">
                        <span className="truncate">{s.name}</span>
                        <span className="tabular-nums font-semibold shrink-0">
                          {s.leads} leads • {s.bookings} booked
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden">
                        <div
                          className="h-full bg-[#A02B2D] rounded-full"
                          style={{ width: `${Math.max(6, Math.round((s.leads / maxSiteLeads) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Construction Progress Bars */}
            <div className="card-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Construction Status</h2>
                <Link href="/construction" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  All Sites →
                </Link>
              </div>
              <div className="space-y-3 text-xs">
                {data.constructionSummary.map((c: any) => (
                  <div key={c.projectId} className="space-y-1">
                    <div className="flex justify-between font-medium">
                      <span className="truncate">{c.name}</span>
                      <span className="tabular-nums font-bold text-[#1E6B4B]">{c.progressPercent}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden">
                      <div
                        className="h-full bg-[#1E6B4B] rounded-full"
                        style={{ width: `${c.progressPercent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#6E6F73] truncate">
                      {c.milestoneTitle} • Target: {c.expectedCompletion}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 4: Live Content Panels (Bookings, Discussions, Visits, Support Tickets, Cross-Site) */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Recent Bookings */}
            <div className="lg:col-span-6 card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#A02B2D]" /> Recent Unit Bookings
                </h2>
                <Link href="/bookings" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  Manage All →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.recentActivity.recentBookings.length === 0 ? (
                  <p className="text-xs text-[#6E6F73]">No unit bookings yet.</p>
                ) : (
                  data.recentActivity.recentBookings.map((b: any) => {
                    const pct = b.totalDealAmount > 0 ? Math.round((b.paidAmount / b.totalDealAmount) * 100) : 0;
                    return (
                      <Link
                        key={b.id}
                        href="/bookings"
                        className="block p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#A02B2D] text-xs space-y-1.5 transition"
                      >
                        <div className="flex items-center justify-between font-semibold">
                          <span>
                            {b.customerName} — {b.projectName} ({b.unitNumber})
                          </span>
                          <span className="font-mono text-[#A02B2D]">{b.bookingCode}</span>
                        </div>
                        <div className="flex items-center justify-between text-[#6E6F73] tabular-nums">
                          <span>Deal: {formatCurrencyINR(b.totalDealAmount)}</span>
                          <span className="text-[#1E6B4B] font-semibold">
                            Paid: {formatCurrencyINR(b.paidAmount)} ({pct}%)
                          </span>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>

            {/* Latest Customer Conversations */}
            <div className="lg:col-span-6 card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#25537B]" /> Latest Customer Discussions
                </h2>
                <Link href="/crm/leads" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  All Leads →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.recentActivity.recentInteractions.length === 0 ? (
                  <p className="text-xs text-[#6E6F73]">No customer discussions logged yet.</p>
                ) : (
                  data.recentActivity.recentInteractions.map((i: any) => (
                    <Link
                      key={i.id}
                      href={`/crm/customers/${i.customerId}`}
                      className="block p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] hover:border-[#A02B2D] text-xs space-y-1 transition"
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span className="inline-flex items-center gap-1.5 text-[#1D1E22]">
                          <Phone className="w-3 h-3 text-[#A02B2D]" />
                          {i.customerName} ({i.projectName})
                        </span>
                        <span className="text-[11px] text-[#6E6F73]">{i.channel}</span>
                      </div>
                      <p className="text-[#4B4B4D] line-clamp-1">{i.summary}</p>
                      <div className="text-[11px] text-[#6E6F73]">
                        By {i.employeeName} • {new Date(i.createdAt).toLocaleDateString('en-IN')}
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            {/* Upcoming Site Visits */}
            <div className="lg:col-span-4 card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#1E6B4B]" /> Upcoming Site Visits
                </h2>
                <Link href="/employee-panel" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  Desk →
                </Link>
              </div>
              {data.recentActivity.upcomingVisits.length === 0 ? (
                <p className="text-xs text-[#6E6F73]">No upcoming visits scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {data.recentActivity.upcomingVisits.map((v: any) => (
                    <Link
                      key={v.id}
                      href={`/crm/customers/${v.customerId}`}
                      className="block p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] text-xs"
                    >
                      <div className="font-semibold">{v.customerName}</div>
                      <div className="text-[#6E6F73]">
                        {v.projectName} • {new Date(v.scheduledAt).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-[#A02B2D] mt-0.5">Host: {v.attendedBy}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Cross-Site Repeat Buyers */}
            <div className="lg:col-span-4 card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#B06D19]" /> Cross-Site Repeat Buyers
                </h2>
                <Link href="/crm/leads?crossSiteOnly=true" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  View →
                </Link>
              </div>
              {data.recentActivity.crossSiteBuyers.length === 0 ? (
                <p className="text-xs text-[#6E6F73]">No cross-site repeat buyers detected yet.</p>
              ) : (
                <div className="space-y-2">
                  {data.recentActivity.crossSiteBuyers.map((c: any) => (
                    <Link
                      key={c.leadId}
                      href={`/crm/customers/${c.customerId}`}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#FDF6EA] border border-[#E7C996] text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#1D1E22]">{c.customerName}</div>
                        <div className="text-[#8A530F]">
                          {c.projectName} • {c.customerCode}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#8A530F]" />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Open Support Tickets */}
            <div className="lg:col-span-4 card-surface rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-2.5">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <LifeBuoy className="w-4 h-4 text-[#A02B2D]" /> Open Support Tickets
                </h2>
                <Link href="/support" className="text-xs font-semibold text-[#A02B2D] hover:underline">
                  Helpdesk →
                </Link>
              </div>
              {data.recentActivity.openSupportTickets.length === 0 ? (
                <p className="text-xs text-[#6E6F73]">All customer tickets resolved!</p>
              ) : (
                <div className="space-y-2">
                  {data.recentActivity.openSupportTickets.map((t: any) => (
                    <Link
                      key={t.id}
                      href="/support"
                      className="block p-2.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs"
                    >
                      <div className="flex justify-between font-semibold">
                        <span className="truncate">{t.subject}</span>
                        <span className="text-[#A02B2D] shrink-0 ml-1">{t.priority}</span>
                      </div>
                      <div className="text-[#6E6F73] mt-0.5">
                        {t.customerName} • {t.projectName}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'sites' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E2DA] bg-[#FAF9F6] text-xs font-semibold uppercase text-[#6E6F73]">
                  <th className="py-3.5 px-4">Project / Site</th>
                  <th className="py-3.5 px-4">Leads</th>
                  <th className="py-3.5 px-4">Visits</th>
                  <th className="py-3.5 px-4">Bookings</th>
                  <th className="py-3.5 px-4">Available Units</th>
                  <th className="py-3.5 px-4">Booked Revenue</th>
                  <th className="py-3.5 px-4">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] tabular-nums">
                {data.siteWise.map((s: any) => (
                  <tr key={s.projectId} className="hover:bg-[#FAF9F6]">
                    <td className="py-3.5 px-4">
                      <Link
                        href={`/projects/${s.projectId}`}
                        className="font-semibold text-[#A02B2D] hover:underline flex items-center gap-1.5"
                      >
                        <Building2 className="w-4 h-4 shrink-0" />
                        <span>{s.name}</span>
                      </Link>
                      <div className="text-xs text-[#6E6F73]">{s.city} • {s.code}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{s.leads}</td>
                    <td className="py-3.5 px-4">{s.visits}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#1E6B4B]">{s.bookings}</td>
                    <td className="py-3.5 px-4">
                      {s.availableUnits} / {s.totalUnits}
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{formatCurrencyINR(s.revenue)}</td>
                    <td className="py-3.5 px-4 text-[#1E6B4B] font-semibold">
                      {formatCurrencyINR(s.collected)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'employees' && (
        <div className="card-surface rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6E2DA] bg-[#FAF9F6] text-xs font-semibold uppercase text-[#6E6F73]">
                  <th className="py-3.5 px-4">Staff Member</th>
                  <th className="py-3.5 px-4">Leads</th>
                  <th className="py-3.5 px-4">Calls / Notes</th>
                  <th className="py-3.5 px-4">Visits</th>
                  <th className="py-3.5 px-4">Bookings</th>
                  <th className="py-3.5 px-4">Revenue</th>
                  <th className="py-3.5 px-4">Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] tabular-nums">
                {data.employeeWise.map((e: any) => (
                  <tr key={e.employeeId} className="hover:bg-[#FAF9F6]">
                    <td className="py-3.5 px-4">
                      <Link href="/team" className="font-semibold text-[#A02B2D] hover:underline">
                        {e.fullName}
                      </Link>
                      <div className="text-xs text-[#6E6F73]">
                        {e.roleName} • {e.employeeCode}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{e.leadsAssigned}</td>
                    <td className="py-3.5 px-4">{e.interactions}</td>
                    <td className="py-3.5 px-4">{e.siteVisits}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#1E6B4B]">{e.bookings}</td>
                    <td className="py-3.5 px-4 font-semibold">{formatCurrencyINR(e.revenue)}</td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FBF2F2] text-[#A02B2D] text-xs font-semibold">
                        <TrendingUp className="w-3 h-3" /> {e.conversionRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
