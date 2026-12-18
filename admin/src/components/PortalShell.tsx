'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  Users,
  Kanban,
  Briefcase,
  Receipt,
  HardHat,
  LifeBuoy,
  Filter,
  FileBarChart2,
  UserCog,
  Shield,
  LogOut,
  Menu,
  X,
  MapPin,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { PermissionCode } from '@/shared';

const NAV_GROUPS = [
  {
    group: 'Home & Daily Work',
    items: [
      { href: '/dashboard', label: 'Overview Dashboard', sub: 'Business, Sites & Team', icon: LayoutDashboard, permission: null },
      { href: '/employee-panel', label: 'My Daily Desk', sub: 'Calls, Visits & Tasks', icon: Briefcase, permission: null },
    ],
  },
  {
    group: 'Sales & Customers',
    items: [
      { href: '/crm/leads', label: 'Customers & Leads', sub: 'History & 360° Profile', icon: Users, permission: null },
      { href: '/crm/pipeline', label: 'Sales Pipeline', sub: 'Drag & Drop Stages', icon: Kanban, permission: null },
      { href: '/bookings', label: 'Bookings & Allotments', sub: 'Flats, KYC & Agreements', icon: Receipt, permission: null },
      { href: '/segments', label: 'Customer Filter', sub: 'Search Buyers by Budget', icon: Filter, permission: null },
    ],
  },
  {
    group: 'Sites & Support',
    items: [
      { href: '/projects', label: '15+ Sites & Flats', sub: 'Towers, Units & Pricing', icon: Building2, permission: null },
      { href: '/construction', label: 'Site Construction', sub: 'Auto Progress & Contractor Desk', icon: HardHat, permission: null, contractorAllowed: true },
      { href: '/support', label: 'Customer Support', sub: 'Complaints & Tickets', icon: LifeBuoy, permission: null },
      { href: '/reports', label: 'Reports & Print', sub: 'Summary & CSV Export', icon: FileBarChart2, permission: null },
    ],
  },
  {
    group: 'Staff & Settings',
    items: [
      { href: '/team', label: 'Staff & Attendance', sub: 'Employees, Leaves & Goals', icon: UserCog, permission: null },
      { href: '/admin', label: 'Permissions & Logs', sub: 'Roles, Logins & Audit', icon: Shield, permission: PermissionCode.SECURITY_LOGS_VIEW },
    ],
  },
];

export function PortalShell({ children }: { children: React.ReactNode }) {
  const { user, logout, hasPermission } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isContractor = user?.roleCode === 'CONTRACTOR';

  useEffect(() => {
    if (isContractor && !pathname.startsWith('/construction')) {
      router.replace('/construction');
    }
  }, [isContractor, pathname, router]);

  if (!user) return null;

  const isItemVisible = (item: any) => {
    if (isContractor) {
      return Boolean(item.contractorAllowed);
    }
    return !item.permission || hasPermission(item.permission);
  };

  const allItems = NAV_GROUPS.flatMap((g) => g.items).filter(isItemVisible);
  const currentNav = allItems.find(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/'),
  );

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#E6E2DA] text-[#1D1E22]">
      {/* Exact Vector Shyam Group Logo */}
      <div className="px-5 py-4 border-b border-[#E6E2DA] flex items-center justify-center shrink-0">
        <Link
          href={isContractor ? '/construction' : '/dashboard'}
          className="block"
          onClick={() => setMobileOpen(false)}
        >
          <img
            src="/brand/shyam-logo-compact.svg"
            alt="Shyam Group"
            className="h-12 w-auto object-contain"
          />
        </Link>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto">
        {NAV_GROUPS.map((grp) => {
          const visible = grp.items.filter(isItemVisible);
          if (visible.length === 0) return null;
          return (
            <div key={grp.group} className="space-y-1">
              <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E6F73]">
                {grp.group}
              </div>
              {visible.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + '/');
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`group flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-sm transition border-l-[3px] ${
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
                      <div className="text-[11px] text-[#6E6F73] font-normal truncate mt-0.5">
                        {item.sub}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Signed-in User Card */}
      <div className="p-3.5 border-t border-[#E6E2DA] bg-[#FAF9F6] space-y-2.5 shrink-0">
        <div className="rounded-xl bg-white border border-[#E6E2DA] p-3 text-xs">
          <div className="font-semibold text-[#1D1E22] truncate text-sm">{user.fullName}</div>
          <div className="text-[#6E6F73] mt-0.5 flex items-center justify-between">
            <span>{user.roleName}</span>
            <span className="font-mono text-[11px] text-[#4B4B4D]">{user.employeeCode}</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#E6E2DA] flex items-center gap-1.5 text-xs font-medium text-[#A02B2D]">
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
          className="w-full min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#4B4B4D] bg-white border border-[#E6E2DA] hover:border-[#A02B2D] hover:text-[#A02B2D] transition"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  const isPipeline = pathname === '/crm/pipeline';

  return (
    <div className="min-h-screen flex bg-[#F8F6F2]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 h-full">
            <SidebarContent />
          </div>
          <div className="flex-1 bg-black/35 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Clean Top Context Strip */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E6E2DA] px-4 md:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-[#F8F6F2] text-[#1D1E22]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src="/brand/shyam-logo-compact.svg"
              alt="Shyam Group"
              className="h-7 w-auto lg:hidden"
            />
            <div className="hidden sm:flex items-center gap-2 text-sm text-[#6E6F73]">
              <span className="font-semibold text-[#1D1E22]">{currentNav?.label || 'Shyam Group'}</span>
              {currentNav?.sub && (
                <>
                  <span className="text-[#BDBFC1]">/</span>
                  <span className="text-xs">{currentNav.sub}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F6F2] border border-[#E6E2DA] text-xs font-medium text-[#4B4B4D] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#1E6B4B] shrink-0" />
              {user.roleName}
            </span>
            {!isContractor && (
              <Link
                href="/employee-panel"
                className="px-3.5 py-2 rounded-lg bg-[#FBF2F2] border border-[#E8C5C6] text-xs font-semibold text-[#A02B2D] hover:bg-[#A02B2D] hover:text-white transition whitespace-nowrap"
              >
                My Desk
              </Link>
            )}
          </div>
        </header>

        <main
          className={
            isPipeline
              ? 'flex-1 flex flex-col min-w-0 h-[calc(100vh-3.5rem)] overflow-hidden'
              : 'flex-1 p-4 md:p-6 lg:p-8 max-w-[1440px] w-full mx-auto'
          }
        >
          {children}
        </main>
      </div>

      {/* Senior-Friendly Mobile Bottom Navigation Bar */}
      {isContractor ? (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E6E2DA] grid grid-cols-2 h-16 px-2">
          <Link
            href="/construction"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold ${
              pathname.startsWith('/construction') ? 'text-[#A02B2D]' : 'text-[#6E6F73]'
            }`}
          >
            <HardHat className="w-5 h-5" />
            <span>Site Construction</span>
          </Link>
          <button
            type="button"
            onClick={logout}
            className="flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold text-[#6E6F73]"
          >
            <LogOut className="w-5 h-5" />
            <span>Sign Out</span>
          </button>
        </nav>
      ) : (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E6E2DA] grid grid-cols-5 h-16 px-1">
          <Link
            href="/dashboard"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold ${
              pathname === '/dashboard' ? 'text-[#A02B2D]' : 'text-[#6E6F73]'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Home</span>
          </Link>
          <Link
            href="/crm/leads"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold ${
              pathname.startsWith('/crm/leads') ? 'text-[#A02B2D]' : 'text-[#6E6F73]'
            }`}
          >
            <Users className="w-5 h-5" />
            <span>Leads</span>
          </Link>
          <Link
            href="/bookings"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold ${
              pathname === '/bookings' ? 'text-[#A02B2D]' : 'text-[#6E6F73]'
            }`}
          >
            <Receipt className="w-5 h-5" />
            <span>Bookings</span>
          </Link>
          <Link
            href="/employee-panel"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold ${
              pathname === '/employee-panel' ? 'text-[#A02B2D]' : 'text-[#6E6F73]'
            }`}
          >
            <Briefcase className="w-5 h-5" />
            <span>My Desk</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-semibold text-[#6E6F73]"
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        </nav>
      )}
    </div>
  );
}
