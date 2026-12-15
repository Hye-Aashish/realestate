'use client';

import React, { useState, useEffect } from 'react';
import { Lock, Mail, ArrowRight, Building2, CheckCircle2, UserCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface DemoAccount {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  designation?: string;
  roleCode: string;
  roleName: string;
  sitesCount: number;
}

const FALLBACK_ACCOUNTS: DemoAccount[] = [
  { id: '1', employeeCode: 'SG-EMP-0001', fullName: 'Vikram Shyam (Director)', email: 'headoffice@shyamgroup.com', roleCode: 'HEAD_OFFICE', roleName: 'Head Office', sitesCount: 15 },
  { id: '2', employeeCode: 'SG-EMP-0002', fullName: 'Aarav Mehta', email: 'pm@shyamgroup.com', roleCode: 'PROJECT_MANAGER', roleName: 'Project Manager', sitesCount: 4 },
  { id: '3', employeeCode: 'SG-EMP-0003', fullName: 'Neha Desai', email: 'sitemanager@shyamgroup.com', roleCode: 'SITE_MANAGER', roleName: 'Site Manager', sitesCount: 2 },
  { id: '4', employeeCode: 'SG-EMP-0004', fullName: 'Rohan Joshi', email: 'tl@shyamgroup.com', roleCode: 'TEAM_LEADER', roleName: 'Team Leader', sitesCount: 3 },
  { id: '5', employeeCode: 'SG-EMP-0005', fullName: 'Priya Shah', email: 'sales1@shyamgroup.com', roleCode: 'SALES_EXECUTIVE', roleName: 'Sales Executive', sitesCount: 1 },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('headoffice@shyamgroup.com');
  const [password, setPassword] = useState('Password@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [accounts, setAccounts] = useState<DemoAccount[]>(FALLBACK_ACCOUNTS);

  useEffect(() => {
    apiFetch<DemoAccount[]>('/auth/demo-accounts', {}, false)
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setAccounts(list);
        }
      })
      .catch(() => {
        // Fallback already populated
      });
  }, []);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setError('');
    setSubmitting(true);
    try {
      await login(loginEmail, loginPass);
    } catch (err: any) {
      setError(
        err?.message === 'Failed to fetch'
          ? 'Cannot reach API server on port 4000. Please ensure backend is running.'
          : err?.message || 'Invalid email or password',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleQuickRoleClick = async (acc: DemoAccount) => {
    setEmail(acc.email);
    setPassword('Password@123');
    await performLogin(acc.email, 'Password@123');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8F6F2]">
      {/* Left Architectural Brand Column */}
      <div className="lg:col-span-5 bg-white border-b lg:border-b-0 lg:border-r border-[#E6E2DA] p-6 lg:p-10 flex flex-col justify-between">
        <div>
          <div className="pb-5 border-b border-[#E6E2DA]">
            <img
              src="/brand/shyam-logo.svg"
              alt="Shyam Group"
              className="h-16 w-auto object-contain"
            />
          </div>

          <h1 className="mt-6 text-2xl font-semibold text-[#1D1E22] leading-snug">
            Centralized CRM & Site Operations for 15+ Properties.
          </h1>
          <p className="mt-2 text-xs text-[#6E6F73] leading-relaxed">
            Track buyers across sites with one Customer ID, log every conversation, drag-and-drop leads across dynamic stages, and test role permissions live.
          </p>

          <ul className="mt-4 space-y-1.5 text-xs text-[#4B4B4D]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A02B2D] shrink-0" />
              <span>Automatic cross-site visitor detection across 15+ sites</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A02B2D] shrink-0" />
              <span>Full conversation & visit timeline on every lead click</span>
            </li>
          </ul>
        </div>

        {/* Dynamic Role Switcher Sidebar (1-Click Sign In) */}
        <div className="mt-6 pt-5 border-t border-[#E6E2DA]">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6F73]">
              <Building2 className="w-3.5 h-3.5 text-[#A02B2D]" />
              <span>Click Any Role to Login Instantly ({accounts.length})</span>
            </div>
            <span className="font-mono text-[10px] text-[#6E6F73]">Pass: Password@123</span>
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-64 overflow-y-auto pr-1">
            {accounts.map((acc) => {
              const selected = email === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickRoleClick(acc)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left text-xs transition ${
                    selected
                      ? 'bg-[#FBF2F2] border-[#A02B2D]/45 text-[#A02B2D]'
                      : 'bg-[#F8F6F2] hover:bg-[#F2EFE9] border-[#E6E2DA] text-[#1D1E22]'
                  } disabled:opacity-60`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold flex items-center gap-1.5 truncate">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{acc.roleName}</span>
                      <span className="font-normal text-[#6E6F73]">• {acc.fullName}</span>
                    </div>
                    <div className="text-[10px] text-[#6E6F73] font-mono mt-0.5">
                      {acc.email} ({acc.roleCode === 'HEAD_OFFICE' ? 'All 15+ Sites' : `${acc.sitesCount} Site(s)`})
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="lg:col-span-7 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md card-surface rounded-2xl p-8">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#A02B2D]">
            <span className="w-2 h-2 rounded-full bg-[#A02B2D]" />
            <span>Internal Management Portal</span>
          </div>
          <h2 className="text-2xl font-semibold text-[#1D1E22] mt-2">Sign in to continue</h2>
          <p className="text-sm text-[#6E6F73] mt-1">
            Click any role on the left to jump right in, or sign in manually below.
          </p>

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-medium text-[#A02B2D]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4B4B4D] mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6E6F73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] focus:bg-white text-sm focus:border-[#A02B2D] outline-none transition"
                  placeholder="name@shyamgroup.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4B4B4D] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6E6F73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-[#E6E2DA] bg-[#FAF9F6] focus:bg-white text-sm focus:border-[#A02B2D] outline-none transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 btn-primary font-semibold text-sm py-2.5 px-4 rounded-lg disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In to Workspace'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
