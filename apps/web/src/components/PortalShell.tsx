'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Users,
  Kanban,
  Briefcase,
  UserCog,
  Shield,
  LogOut,
  Menu,
  X,
  MapPin,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { PermissionCode } from '@realestate/shared';

const NAV_ITEMS = [
  {
    href: '/employee-panel',
    label: 'My Desk',
    sub: 'Follow-ups, Visits & Tasks',
    icon: Briefcase,
    permission: null,
  },
  {
    href: '/crm/leads',
    label: 'Leads & Customers',
    sub: 'Centralized CRM & 360°',
    icon: Users,
    permission: null,
  },
  {
    href: '/crm/pipeline',
    label: 'Sales Pipeline',
    sub: '10-Stage Funnel Board',
    icon: Kanban,
    permission: null,
  },
  {
    href: '/projects',
    label: 'Projects & Units',
    sub: '15+ Sites & Inventory',
    icon: Building2,
    permission: null,
  },
  {
    href: '/team',
    label: 'Team & Attendance',
    sub: 'Staff, Leaves & Targets',
    icon: UserCog,
    permission: null,
  },
  {
    href: '/admin',
    label: 'Security & Audit',
    sub: 'RBAC, Logins & Activity',
    icon: Shield,
    permission: PermissionCode.SECURITY_LOGS_VIEW,
  },
];

export function PortalShell({ children }: { children: React.ReactNode }) {
  const { user, logout, hasPermission } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || hasPermission(item.permission),
  );

  const currentNav = visibleItems.find(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/'),
  );

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E6E2DA] text-[#1D1E22]">
      {/* Exact Vector Shyam Group Logo */}
      <div className="px-5 py-4 border-b border-[#E6E2DA] flex items-center justify-center">
        <Link href="/crm/leads" className="block" onClick={() => setMobileOpen(false)}>
          <img
            src="/brand/shyam-logo-compact.svg"
            alt="Shyam Group"
            className="h-12 w-auto object-contain"
          />
        </Link>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#6E6F73]">
          Workspace
        </div>
        {visibleItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition border-l-[3px] ${
                active
                  ? 'bg-[#FBF2F2] border-[#A02B2D] text-[#A02B2D] font-semibold'
                  : 'border-transparent text-[#4B4B4D] hover:bg-[#F8F6F2] hover:text-[#1D1E22] font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-[#A02B2D]' : 'text-[#6E6F73] group-hover:text-[#1D1E22]'
                }`}
              />
              <div className="min-w-0">
                <div className="leading-tight truncate">{item.label}</div>
                <div className="text-[10px] text-[#6E6F73] font-normal truncate mt-0.5">
                  {item.sub}
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Signed-in User Card */}
      <div className="p-3.5 border-t border-[#E6E2DA] bg-[#FAF9F6] space-y-2.5">
        <div className="rounded-xl bg-white border border-[#E6E2DA] p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#1D1E22] truncate">{user.fullName}</span>
          </div>
          <div className="text-[#6E6F73] mt-0.5 flex items-center justify-between">
            <span>{user.roleName}</span>
            <span className="font-mono text-[10px] text-[#4B4B4D]">{user.employeeCode}</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#E6E2DA] flex items-center gap-1.5 text-[11px] font-medium text-[#A02B2D]">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {user.roleCode === 'HEAD_OFFICE'
                ? 'All 15+ Sites Access'
                : `${user.sites.length} Assigned Site(s)`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-[#4B4B4D] bg-white border border-[#E6E2DA] hover:border-[#A02B2D] hover:text-[#A02B2D] transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F6F2]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-black/30 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Context Strip */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6E2DA] px-4 md:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg hover:bg-[#F8F6F2] text-[#4B4B4D]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src="/brand/shyam-logo-compact.svg"
              alt="Shyam Group"
              className="h-7 w-auto lg:hidden"
            />
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#6E6F73]">
              <span className="font-semibold text-[#1D1E22]">{currentNav?.label || 'Shyam Group'}</span>
              {currentNav?.sub && (
                <>
                  <span className="text-[#BDBFC1]">/</span>
                  <span>{currentNav.sub}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F8F6F2] border border-[#E6E2DA] text-[11px] font-medium text-[#4B4B4D]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1E6B4B]" />
              {user.roleName}
            </span>
            <Link
              href="/employee-panel"
              className="px-3 py-1.5 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-semibold text-[#A02B2D] hover:bg-[#A02B2D] hover:text-white transition"
            >
              My Desk
            </Link>
          </div>
        </header>

        <main
          className={
            pathname === '/crm/pipeline'
              ? 'flex-1 flex flex-col min-w-0 h-[calc(100vh-3.5rem)] overflow-hidden'
              : 'flex-1 p-4 md:p-6 lg:p-8 max-w-[1440px] w-full mx-auto'
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
