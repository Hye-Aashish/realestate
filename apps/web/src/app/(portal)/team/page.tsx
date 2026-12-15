'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, MapPin, BarChart3, X, Pencil } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { LeaveStatus, PermissionCode, RoleCode, ROLE_LABELS, formatCurrencyINR } from '@realestate/shared';
import { useAuth } from '@/lib/auth-context';

export default function TeamPage() {
  const { hasPermission } = useAuth();
  const [employees, setEmployees] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [targets, setTargets] = useState<any[]>([]);
  const [tab, setTab] = useState<'directory' | 'attendance' | 'leaves' | 'targets'>('directory');

  // Dynamic Modals
  const [showCreateEmp, setShowCreateEmp] = useState(false);
  const [empForm, setEmpForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    designation: 'Sales Executive',
    roleCode: RoleCode.SALES_EXECUTIVE,
    password: 'Password@123',
    siteIds: [] as string[],
  });

  const [siteModalEmp, setSiteModalEmp] = useState<any>(null);
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [perfModal, setPerfModal] = useState<any>(null);

  const [showTargetModal, setShowTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    userId: '',
    projectId: '',
    month: new Date().toISOString().slice(0, 7),
    leadsTarget: 30,
    visitsTarget: 12,
    bookingsTarget: 3,
    revenueTarget: 20000000,
  });

  const [leaveForm, setLeaveForm] = useState({
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    leaveType: 'CASUAL',
    reason: '',
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [editEmp, setEditEmp] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    designation: '',
    roleCode: '',
    isActive: true,
  });

  const loadAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const [empRes, rolesRes, projRes, attRes, lvRes, tgtRes] = await Promise.all([
        apiFetch<any[]>('/employees'),
        apiFetch<any[]>('/employees/roles').catch(() => []),
        apiFetch<any[]>('/projects'),
        apiFetch<any[]>('/employees/attendance'),
        apiFetch<any[]>('/employees/leaves'),
        apiFetch<any[]>('/employees/targets'),
      ]);
      setEmployees(empRes);
      setRoles(rolesRes);
      setProjects(projRes);
      setAttendance(attRes);
      setLeaves(lvRes);
      setTargets(tgtRes);
      if (empRes.length > 0 && !targetForm.userId) {
        setTargetForm((t) => ({ ...t, userId: empRes[0].id }));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load team data');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/employees', {
        method: 'POST',
        body: JSON.stringify(empForm),
      });
      setShowCreateEmp(false);
      setEmpForm({
        fullName: '',
        email: '',
        phone: '',
        designation: 'Sales Executive',
        roleCode: RoleCode.SALES_EXECUTIVE,
        password: 'Password@123',
        siteIds: [],
      });
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not create employee');
    }
  };

  const openEditEmployee = (emp: any) => {
    setEditEmp(emp);
    setEditForm({
      fullName: emp.fullName,
      phone: emp.phone,
      designation: emp.designation || '',
      roleCode: emp.role.code,
      isActive: emp.isActive,
    });
  };

  const handleUpdateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp) return;
    setErrorMsg('');
    try {
      await apiFetch(`/employees/${editEmp.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      });
      setEditEmp(null);
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update employee');
    }
  };

  const openSitesModal = (emp: any) => {
    setSiteModalEmp(emp);
    setSelectedSiteIds(emp.sites.map((s: any) => s.id));
  };

  const saveAssignedSites = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteModalEmp) return;
    setErrorMsg('');
    try {
      await apiFetch(`/employees/${siteModalEmp.id}/sites`, {
        method: 'PUT',
        body: JSON.stringify({ siteIds: selectedSiteIds }),
      });
      setSiteModalEmp(null);
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update assigned sites');
    }
  };

  const openPerformance = async (emp: any) => {
    setErrorMsg('');
    try {
      const perf = await apiFetch<any>(`/employees/${emp.id}/performance`);
      setPerfModal({ emp, perf });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load performance stats');
    }
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/employees/targets', {
        method: 'POST',
        body: JSON.stringify({
          ...targetForm,
          projectId: targetForm.projectId || undefined,
          leadsTarget: Number(targetForm.leadsTarget),
          visitsTarget: Number(targetForm.visitsTarget),
          bookingsTarget: Number(targetForm.bookingsTarget),
          revenueTarget: Number(targetForm.revenueTarget),
        }),
      });
      setShowTargetModal(false);
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save target');
    }
  };

  const applyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiFetch('/employees/leaves', {
        method: 'POST',
        body: JSON.stringify(leaveForm),
      });
      setLeaveForm({ ...leaveForm, reason: '' });
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit leave request');
    }
  };

  const decideLeave = async (id: string, status: LeaveStatus) => {
    setErrorMsg('');
    try {
      await apiFetch(`/employees/leaves/${id}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      loadAll();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update leave status');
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
          <h1 className="text-2xl font-semibold tracking-tight">Team, Attendance, Leaves & Targets</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Dynamic staff onboarding, multi-site assignment, attendance register, leave approvals, and performance tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasPermission(PermissionCode.TARGETS_MANAGE) && (
            <button
              type="button"
              onClick={() => setShowTargetModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold hover:border-[#A02B2D]"
            >
              <Plus className="w-3.5 h-3.5" /> Set Monthly Target
            </button>
          )}
          {hasPermission(PermissionCode.EMPLOYEES_MANAGE) && (
            <button
              type="button"
              onClick={() => setShowCreateEmp(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add Employee
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E6E2DA] pb-3">
        {(['directory', 'attendance', 'leaves', 'targets'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize transition ${
              tab === t ? 'bg-[#A02B2D] text-white' : 'bg-white border border-[#E6E2DA] text-[#1D1E22]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'directory' && (
        <div className="card-surface rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-[#FAF9F6] text-[11px] uppercase text-[#6E6F73]">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Role & Reporting</th>
                  <th className="py-3 px-4">Assigned Sites</th>
                  <th className="py-3 px-4">Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{e.fullName}</div>
                      <div className="text-xs text-[#6E6F73] font-mono">
                        {e.employeeCode} • {e.email}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[#FBF2F2] text-[#A02B2D] text-xs font-semibold">
                        {e.role.name}
                      </span>
                      {e.manager && (
                        <div className="text-xs text-[#6E6F73] mt-1">Reports to: {e.manager.fullName}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {e.role.code === 'HEAD_OFFICE'
                        ? 'All 15+ Sites'
                        : e.sites.map((s: any) => s.name).join(', ') || 'None'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                      {e._count.assignedLeads} Leads • {e._count.attendedVisits} Visits
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openPerformance(e)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold hover:border-[#A02B2D]"
                      >
                        <BarChart3 className="w-3.5 h-3.5" /> Stats
                      </button>
                      {hasPermission(PermissionCode.EMPLOYEES_MANAGE) && (
                        <button
                          type="button"
                          onClick={() => openEditEmployee(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white text-xs font-semibold hover:border-[#A02B2D]"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}
                      {hasPermission(PermissionCode.EMPLOYEES_MANAGE) && e.role.code !== 'HEAD_OFFICE' && (
                        <button
                          type="button"
                          onClick={() => openSitesModal(e)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FBF2F2] text-[#A02B2D] text-xs font-semibold"
                        >
                          <MapPin className="w-3.5 h-3.5" /> Sites
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <div className="card-surface rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-[11px] uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Site / Location</th>
                <th className="py-3 px-4">Check In</th>
                <th className="py-3 px-4">Check Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] text-xs">
              {attendance.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#6E6F73]">
                    No attendance logs recorded yet. Check in from My Desk.
                  </td>
                </tr>
              ) : (
                attendance.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4 font-mono">{a.date}</td>
                    <td className="py-3 px-4 font-semibold">{a.user.fullName}</td>
                    <td className="py-3 px-4">{a.project?.name || a.locationTag}</td>
                    <td className="py-3 px-4">{new Date(a.checkInAt).toLocaleTimeString('en-IN')}</td>
                    <td className="py-3 px-4">
                      {a.checkOutAt ? new Date(a.checkOutAt).toLocaleTimeString('en-IN') : 'Active'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Apply for Leave</h2>
            <form onSubmit={applyLeave} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">From</label>
                  <input
                    type="date"
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded border border-[#E6E2DA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">To</label>
                  <input
                    type="date"
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded border border-[#E6E2DA]"
                  />
                </div>
              </div>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
                className="w-full px-2.5 py-2 rounded border border-[#E6E2DA] bg-white"
              >
                <option value="CASUAL">Casual Leave</option>
                <option value="SICK">Sick Leave</option>
                <option value="EARNED">Earned Leave</option>
              </select>
              <textarea
                required
                rows={3}
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                placeholder="Reason..."
                className="w-full px-2.5 py-2 rounded border border-[#E6E2DA]"
              />
              <button type="submit" className="w-full py-2 rounded-lg btn-primary font-semibold">
                Submit Leave Request
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 card-surface rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Leave Requests</h2>
            <div className="space-y-2.5">
              {leaves.length === 0 ? (
                <p className="text-xs text-[#6E6F73]">No leave requests submitted.</p>
              ) : (
                leaves.map((l) => (
                  <div key={l.id} className="p-3 rounded-lg border border-[#E6E2DA] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold">
                        {l.user.fullName} ({l.leaveType})
                      </div>
                      <div className="text-[#6E6F73] mt-0.5">
                        {l.startDate} → {l.endDate} • {l.reason}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#F1F0ED] font-semibold">{l.status}</span>
                      {l.status === 'PENDING' && hasPermission(PermissionCode.ATTENDANCE_APPROVE) && (
                        <>
                          <button
                            type="button"
                            onClick={() => decideLeave(l.id, LeaveStatus.APPROVED)}
                            className="px-2.5 py-1 rounded bg-[#1E6B4B] text-white font-semibold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => decideLeave(l.id, LeaveStatus.REJECTED)}
                            className="px-2.5 py-1 rounded bg-[#A02B2D] text-white font-semibold"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'targets' && (
        <div className="card-surface rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b bg-[#FAF9F6] text-[11px] uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Month</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Project</th>
                <th className="py-3 px-4">Targets (Leads / Visits / Bookings / Revenue)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] text-xs tabular-nums">
              {targets.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-mono">{t.month}</td>
                  <td className="py-3 px-4 font-semibold">{t.user.fullName}</td>
                  <td className="py-3 px-4">{t.project?.name || 'All'}</td>
                  <td className="py-3 px-4">
                    {t.leadsTarget} Leads • {t.visitsTarget} Visits • {t.bookingsTarget} Bookings •{' '}
                    {formatCurrencyINR(t.revenueTarget)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Employee Modal */}
      {showCreateEmp && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Add Employee Account</h3>
              <button type="button" onClick={() => setShowCreateEmp(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input
                  required
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={empForm.email}
                  onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Phone *</label>
                <input
                  required
                  value={empForm.phone}
                  onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                  placeholder="+9198..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role *</label>
                <select
                  value={empForm.roleCode}
                  onChange={(e) => setEmpForm({ ...empForm, roleCode: e.target.value as RoleCode })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {roles.length > 0
                    ? roles.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.name}
                        </option>
                      ))
                    : Object.values(RoleCode).map((rc) => (
                        <option key={rc} value={rc}>
                          {ROLE_LABELS[rc]}
                        </option>
                      ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Designation</label>
                <input
                  value={empForm.designation}
                  onChange={(e) => setEmpForm({ ...empForm, designation: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Initial Password *</label>
                <input
                  required
                  minLength={6}
                  value={empForm.password}
                  onChange={(e) => setEmpForm({ ...empForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1.5">Assign Sites ({empForm.siteIds.length} selected)</label>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 border border-[#E6E2DA] rounded-lg">
                  {projects.map((p) => (
                    <label key={p.id} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={empForm.siteIds.includes(p.id)}
                        onChange={(ev) => {
                          setEmpForm((f) => ({
                            ...f,
                            siteIds: ev.target.checked
                              ? [...f.siteIds, p.id]
                              : f.siteIds.filter((id) => id !== p.id),
                          }));
                        }}
                        className="accent-[#A02B2D]"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreateEmp(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Create Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Sites Modal */}
      {siteModalEmp && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Assign Sites — {siteModalEmp.fullName}</h3>
              <button type="button" onClick={() => setSiteModalEmp(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveAssignedSites} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-1.5 max-h-64 overflow-y-auto p-2 border border-[#E6E2DA] rounded-lg">
                {projects.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 py-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSiteIds.includes(p.id)}
                      onChange={(ev) =>
                        setSelectedSiteIds((prev) =>
                          ev.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                        )
                      }
                      className="accent-[#A02B2D]"
                    />
                    <span className="font-medium">{p.name}</span>
                    <span className="text-[#6E6F73]">({p.city})</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setSiteModalEmp(null)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Save Sites
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Performance Stats Modal */}
      {perfModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Performance — {perfModal.emp.fullName}</h3>
              <button type="button" onClick={() => setPerfModal(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                <div className="text-[#6E6F73]">Total Leads</div>
                <div className="text-xl font-bold mt-1">{perfModal.perf.totalLeads}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                <div className="text-[#6E6F73]">Completed Site Visits</div>
                <div className="text-xl font-bold mt-1">{perfModal.perf.completedVisits}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA]">
                <div className="text-[#6E6F73]">Conversions</div>
                <div className="text-xl font-bold mt-1">{perfModal.perf.conversions}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6]">
                <div className="text-[#A02B2D]">Conversion Rate</div>
                <div className="text-xl font-bold text-[#A02B2D] mt-1">{perfModal.perf.conversionRate}%</div>
              </div>
              <div className="p-3 rounded-lg bg-[#EEF7F2] border border-[#BBDCCB]">
                <div className="text-[#1E6B4B]">Unit Bookings</div>
                <div className="text-xl font-bold text-[#1E6B4B] mt-1">{perfModal.perf.bookingsCount ?? 0}</div>
              </div>
              <div className="p-3 rounded-lg bg-[#EEF7F2] border border-[#BBDCCB]">
                <div className="text-[#1E6B4B]">Booked Revenue</div>
                <div className="text-base font-bold text-[#1E6B4B] mt-1">
                  {formatCurrencyINR(perfModal.perf.bookedRevenue || 0)}
                </div>
              </div>
            </div>
            <button type="button" onClick={() => setPerfModal(null)} className="w-full py-2 rounded-lg border border-[#E6E2DA] text-xs font-semibold">
              Close
            </button>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editEmp && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Edit Employee — {editEmp.employeeCode}</h3>
              <button type="button" onClick={() => setEditEmp(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateEmployee} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Phone *</label>
                <input
                  required
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Designation</label>
                <input
                  value={editForm.designation}
                  onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role</label>
                <select
                  value={editForm.roleCode}
                  onChange={(e) => setEditForm({ ...editForm, roleCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {roles.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editForm.isActive}
                  onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
                  className="accent-[#A02B2D]"
                />
                <span className="font-semibold">Account Active</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditEmp(null)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set Monthly Target Modal */}
      {showTargetModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Set Monthly Sales Target</h3>
              <button type="button" onClick={() => setShowTargetModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTarget} className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Employee *</label>
                <select
                  value={targetForm.userId}
                  onChange={(e) => setTargetForm({ ...targetForm, userId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.role.name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Project</label>
                <select
                  value={targetForm.projectId}
                  onChange={(e) => setTargetForm({ ...targetForm, projectId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA] bg-white"
                >
                  <option value="">All Assigned</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Month *</label>
                <input
                  type="month"
                  value={targetForm.month}
                  onChange={(e) => setTargetForm({ ...targetForm, month: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Leads Target</label>
                <input
                  type="number"
                  value={targetForm.leadsTarget}
                  onChange={(e) => setTargetForm({ ...targetForm, leadsTarget: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Site Visits Target</label>
                <input
                  type="number"
                  value={targetForm.visitsTarget}
                  onChange={(e) => setTargetForm({ ...targetForm, visitsTarget: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Bookings Target</label>
                <input
                  type="number"
                  value={targetForm.bookingsTarget}
                  onChange={(e) => setTargetForm({ ...targetForm, bookingsTarget: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Revenue Target (INR)</label>
                <input
                  type="number"
                  value={targetForm.revenueTarget}
                  onChange={(e) => setTargetForm({ ...targetForm, revenueTarget: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div className="col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTargetModal(false)} className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Save Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
