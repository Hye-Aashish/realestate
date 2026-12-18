'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Shield, Activity, KeyRound, Check, Plus, X, UserCog } from 'lucide-react';
import { apiFetch } from '@/lib/api';

export default function AdminSecurityPage() {
  const [rolesData, setRolesData] = useState<{ roles: any[]; permissions: any[]; users?: any[] } | null>(null);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<'rbac' | 'overrides' | 'logins' | 'activity'>('rbac');
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [savingOverride, setSavingOverride] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<string[]>(['leads.view_assigned_sites', 'cross_site.view']);

  const loadData = useCallback(async () => {
    setErrorMsg('');
    try {
      const [r, l, a] = await Promise.all([
        apiFetch<any>('/security/roles'),
        apiFetch<any[]>('/security/login-history'),
        apiFetch<any[]>('/security/activity-logs'),
      ]);
      setRolesData(r);
      setLoginHistory(l || []);
      setActivityLogs(a || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Security & Permissions data requires Admin authorization');
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleRolePermission = async (role: any, permCode: string) => {
    if (role.code === 'HEAD_OFFICE') return;
    setSavingRoleId(role.id);
    setErrorMsg('');
    const has = role.permissionCodes.includes(permCode);
    const nextCodes = has
      ? role.permissionCodes.filter((c: string) => c !== permCode)
      : [...role.permissionCodes, permCode];

    try {
      await apiFetch(`/security/roles/${role.id}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionCodes: nextCodes }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update role permissions');
    } finally {
      setSavingRoleId(null);
    }
  };

  const handleToggleUserOverride = async (userId: string, permissionCode: string, granted: boolean) => {
    setSavingOverride(`${userId}:${permissionCode}`);
    setErrorMsg('');
    try {
      await apiFetch(`/security/users/${userId}/permission-override`, {
        method: 'PUT',
        body: JSON.stringify({ permissionCode, granted }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update user override');
    } finally {
      setSavingOverride(null);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setErrorMsg('');
    try {
      await apiFetch('/security/roles', {
        method: 'POST',
        body: JSON.stringify({
          name: newRoleName.trim(),
          description: newRoleDesc.trim() || undefined,
          permissionCodes: newRolePerms,
        }),
      });
      setShowCreateRole(false);
      setNewRoleName('');
      setNewRoleDesc('');
      await loadData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create custom role');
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
          <h1 className="text-2xl font-semibold tracking-tight">Security, RBAC & Audit Activity</h1>
          <p className="text-sm text-[#6E6F73] mt-0.5">
            Create custom roles, toggle permissions live, and inspect Login History & Activity Logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateRole(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-primary text-xs font-semibold"
        >
          <Plus className="w-4 h-4" /> Create Custom Role
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E6E2DA] pb-3">
        <button
          type="button"
          onClick={() => setTab('rbac')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${
            tab === 'rbac' ? 'bg-[#A02B2D] text-white' : 'bg-white border border-[#E6E2DA]'
          }`}
        >
          <Shield className="w-3.5 h-3.5" /> Roles & Permissions
        </button>
        <button
          type="button"
          onClick={() => setTab('overrides')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${
            tab === 'overrides' ? 'bg-[#A02B2D] text-white' : 'bg-white border border-[#E6E2DA]'
          }`}
        >
          <UserCog className="w-3.5 h-3.5" /> User Overrides
        </button>
        <button
          type="button"
          onClick={() => setTab('logins')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${
            tab === 'logins' ? 'bg-[#A02B2D] text-white' : 'bg-white border border-[#E6E2DA]'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" /> Login History ({loginHistory.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold ${
            tab === 'activity' ? 'bg-[#A02B2D] text-white' : 'bg-white border border-[#E6E2DA]'
          }`}
        >
          <Activity className="w-3.5 h-3.5" /> Activity Logs ({activityLogs.length})
        </button>
      </div>

      {tab === 'rbac' && rolesData && (
        <div className="grid md:grid-cols-2 gap-4">
          {rolesData.roles.map((r) => (
            <div key={r.id} className="card-surface rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
                <div>
                  <h2 className="text-base font-semibold">{r.name}</h2>
                  <span className="font-mono text-xs text-[#6E6F73]">{r.code}</span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#FBF2F2] text-[#A02B2D] text-xs font-semibold">
                  {r.userCount} User(s)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {rolesData.permissions.map((perm) => {
                  const enabled = r.permissionCodes.includes(perm.code);
                  const locked = r.code === 'HEAD_OFFICE';
                  return (
                    <button
                      key={perm.id}
                      type="button"
                      disabled={locked || savingRoleId === r.id}
                      onClick={() => toggleRolePermission(r, perm.code)}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-mono transition ${
                        enabled
                          ? 'bg-[#FBF2F2] border-[#E8C5C6] text-[#A02B2D] font-semibold'
                          : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#6E6F73]'
                      } ${locked ? 'opacity-80 cursor-default' : 'hover:border-[#A02B2D]'}`}
                    >
                      <span className="truncate">{perm.code}</span>
                      {enabled && <Check className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'overrides' && rolesData && (
        <div className="grid md:grid-cols-2 gap-4">
          {(rolesData.users || [])
            .filter((u) => u.roleCode !== 'HEAD_OFFICE')
            .map((u) => {
              const rolePerms =
                rolesData.roles.find((r) => r.code === u.roleCode)?.permissionCodes || [];
              return (
                <div key={u.id} className="card-surface rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
                    <div>
                      <h2 className="text-base font-semibold">{u.fullName}</h2>
                      <div className="text-xs text-[#6E6F73]">
                        {u.roleName} • <span className="font-mono">{u.employeeCode}</span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-semibold">
                      {u.overrides?.length || 0} Override(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {rolesData.permissions.map((perm) => {
                      const ov = u.overrides?.find((o: any) => o.permissionCode === perm.code);
                      const effective = ov ? ov.granted : rolePerms.includes(perm.code);
                      return (
                        <button
                          key={perm.id}
                          type="button"
                          disabled={savingOverride === `${u.id}:${perm.code}`}
                          onClick={() => handleToggleUserOverride(u.id, perm.code, !effective)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-mono transition ${
                            effective
                              ? 'bg-[#EEF7F2] border-[#BBDCCB] text-[#1E6B4B] font-semibold'
                              : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#6E6F73]'
                          } hover:border-[#A02B2D]`}
                        >
                          <span className="truncate">
                            {perm.code}
                            {ov ? (ov.granted ? ' (+)' : ' (-)') : ''}
                          </span>
                          {effective && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {tab === 'logins' && (
        <div className="card-surface rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b bg-[#FAF9F6] uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Email Attempted</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loginHistory.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 px-4 font-mono">{new Date(h.createdAt).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4 font-semibold">{h.emailAttempted}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        h.success ? 'bg-[#EEF7F2] text-[#1E6B4B]' : 'bg-[#FBF2F2] text-[#A02B2D]'
                      }`}
                    >
                      {h.success ? 'SUCCESS' : h.failureReason || 'FAILED'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono">{h.ipAddress}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'activity' && (
        <div className="card-surface rounded-xl overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b bg-[#FAF9F6] uppercase text-[#6E6F73]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {activityLogs.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-mono">{new Date(a.createdAt).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4 font-semibold">{a.user?.fullName || 'System'}</td>
                  <td className="py-3 px-4 font-mono">{a.action}</td>
                  <td className="py-3 px-4">
                    {a.entityType} {a.entityId ? `(${a.entityId.slice(0, 8)}...)` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreateRole && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E6E2DA] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6E2DA] pb-3">
              <h3 className="text-base font-semibold">Create Custom Role</h3>
              <button type="button" onClick={() => setShowCreateRole(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRole} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Role Name *</label>
                <input
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. Regional Head, Channel Partner Desk..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <input
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="What can this role access?"
                  className="w-full px-3 py-2 rounded-lg border border-[#E6E2DA]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Permissions ({newRolePerms.length} selected)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-2 border border-[#E6E2DA] rounded-lg">
                  {rolesData?.permissions.map((perm) => (
                    <label key={perm.id} className="flex items-center gap-2 cursor-pointer font-mono text-[11px]">
                      <input
                        type="checkbox"
                        checked={newRolePerms.includes(perm.code)}
                        onChange={(ev) =>
                          setNewRolePerms((prev) =>
                            ev.target.checked
                              ? [...prev, perm.code]
                              : prev.filter((c) => c !== perm.code),
                          )
                        }
                        className="accent-[#A02B2D]"
                      />
                      <span className="truncate">{perm.code}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateRole(false)}
                  className="px-4 py-2 rounded-lg border border-[#E6E2DA] font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg btn-primary font-semibold">
                  Create Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
