'use client';

import React from 'react';
import { AlertTriangle, UserCheck, MapPin, Calendar, IndianRupee, History } from 'lucide-react';
import { formatCurrencyINR } from '@realestate/shared';

export interface CrossSiteCustomerSummary {
  id: string;
  customerCode: string;
  fullName: string;
  primaryPhone: string;
  email?: string | null;
  preferredConfig?: string | null;
  preferredBudgetMin?: number | null;
  preferredBudgetMax?: number | null;
  totalProjectsInquired: number;
  totalSiteVisits: number;
  scheduledVisitsCount: number;
  lastVisitDate?: string | null;
  lastAttendedBy?: string | null;
  lastProjectVisited?: string | null;
  previousDiscussions: Array<{
    project: string;
    attendedBy: string;
    date: string;
    summary: string;
    budgetDiscussed?: number | null;
  }>;
}

export function CrossSiteAlertBanner({
  customer,
  onOpen360,
}: {
  customer: CrossSiteCustomerSummary;
  onOpen360?: (customerId: string) => void;
}) {
  return (
    <div className="rounded-xl border border-[#B06D19]/35 bg-[#FDF6EA] p-4 text-[#1D1E22]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#B06D19] text-white shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#8A530F]">
                Existing Cross-Site Customer Found
              </span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-white border border-[#B06D19]/30 font-semibold text-[#4B4B4D]">
                {customer.customerCode}
              </span>
            </div>
            <p className="text-xs text-[#6E6F73] mt-0.5">
              <strong className="text-[#1D1E22]">{customer.fullName}</strong> ({customer.primaryPhone}) already visited{' '}
              <strong>{customer.totalProjectsInquired} project(s)</strong> ({customer.totalSiteVisits} completed visit(s)).
            </p>
          </div>
        </div>

        {onOpen360 && (
          <button
            type="button"
            onClick={() => onOpen360(customer.id)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg btn-primary"
          >
            <History className="w-3.5 h-3.5" />
            Open Customer 360°
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 pt-3 border-t border-[#B06D19]/20 text-xs">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-[#8A530F]" />
          <div>
            <div className="text-[11px] text-[#6E6F73]">Last Project</div>
            <div className="font-semibold">{customer.lastProjectVisited || 'N/A'}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <UserCheck className="w-3.5 h-3.5 text-[#8A530F]" />
          <div>
            <div className="text-[11px] text-[#6E6F73]">Attended By</div>
            <div className="font-semibold">{customer.lastAttendedBy || 'Unassigned'}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-[#8A530F]" />
          <div>
            <div className="text-[11px] text-[#6E6F73]">Last Visit Date</div>
            <div className="font-semibold">
              {customer.lastVisitDate ? new Date(customer.lastVisitDate).toLocaleDateString('en-IN') : 'No visit yet'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <IndianRupee className="w-3.5 h-3.5 text-[#8A530F]" />
          <div>
            <div className="text-[11px] text-[#6E6F73]">Budget / Config</div>
            <div className="font-semibold tabular-nums">
              {customer.preferredConfig || 'Any'} •{' '}
              {customer.preferredBudgetMax ? formatCurrencyINR(customer.preferredBudgetMax) : 'TBD'}
            </div>
          </div>
        </div>
      </div>

      {customer.previousDiscussions?.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-[#B06D19]/20">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A530F] mb-1">
            Previous Discussion Note
          </div>
          <div className="text-xs bg-white rounded-lg p-2.5 border border-[#B06D19]/20">
            <span className="font-semibold">{customer.previousDiscussions[0].project}</span>
            {' — '}
            {customer.previousDiscussions[0].summary}
          </div>
        </div>
      )}
    </div>
  );
}
