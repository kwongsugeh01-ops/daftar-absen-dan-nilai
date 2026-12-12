import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  DatabaseBackup,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAuthSession,
  AppSettings,
  NavigationPage,
  SchoolClass,
  Student,
} from '../types/academic';
import { OfflineBanner, PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  activePage: NavigationPage;
  onNavigate: (page: NavigationPage) => void;
  sidebarCollapsed: boolean;
  onToggleCollapse: () => void;
  settings: AppSettings;
  students: Student[];
  classes: SchoolClass[];
  adminSession: AdminAuthSession;
  onLogout: () => void;
  pendingParentLeavesCount?: number;
  children: React.ReactNode;
}

interface NavItem {
  id: NavigationPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard },
  { id: 'classes', label: 'Manajemen Kelas', icon: BookOpen },
  { id: 'students', label: 'Data Siswa', icon: Users },
  { id: 'attendance', label: 'Absensi Harian', icon: CalendarCheck },
  { id: 'attendance-recap', label: 'Rekap Absensi', icon: BarChart3 },
  { id: 'parent-portal', label: 'Portal Wali Murid', icon: UserCheck },
  { id: 'grades', label: 'Nilai Siswa', icon: Award },
  { id: 'report-card', label: 'Laporan Hasil Belajar', icon: FileSpreadsheet },
  { id: 'settings', label: 'Pengaturan Aplikasi', icon: Settings },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
];

const PAGE_TITLES: Record<NavigationPage, string> = {
  dashboard: 'Dashboard Utama',
  classes: 'Manajemen Kelas',
  students: 'Manajemen Data Siswa',
  attendance: 'Absensi Harian Siswa',
  'attendance-recap': 'Rekapitulasi Absensi',
  'parent-portal': 'Portal Wali Murid',
  grades: 'Pengelolaan Nilai Siswa',
  'report-card': 'Laporan Hasil Belajar (Rapor)',
  settings: 'Pengaturan Aplikasi',
  backup: 'Backup & Restore Data',
};

export const Layout: React.FC<LayoutProps> = ({
  activePage,
  onNavigate,
  sidebarCollapsed,
  onToggleCollapse,
  settings,
  students,
  classes,
  adminSession,
  onLogout,
  pendingParentLeavesCount = 0,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const handleNavClick = (page: NavigationPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const displayOperator = settings.operatorName || adminSession.username || 'Operator';
  const operatorInitials = displayOperator
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const quickResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { students: [], classes: [] };
    return {
      students: students
        .filter(
          (s) =>
            s.fullName.toLowerCase().includes(q) ||
            s.nis.toLowerCase().includes(q)
        )
        .slice(0, 4),
      classes: classes
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.homeroomTeacher.toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [globalQuery, students, classes]);

  const hasQuickResults =
    quickResults.students.length > 0 || quickResults.classes.length > 0;

  const renderSidebarContent = (isMobile: boolean) => {
    const collapsed = !isMobile && sidebarCollapsed;
    const glideLayoutId = isMobile ? 'sidebarGlideMobile' : 'sidebarGlideDesktop';

    return (
      <div className="flex h-full flex-col bg-[#ECE4EB] text-[#423243]">
        {/* Brand Header */}
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            {settings.schoolLogo ? (
              <img
                src={settings.schoolLogo}
                alt="Logo Sekolah"
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-xl bg-[#FAF8F5] object-contain p-0.5 shadow-xs"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#6D546E] text-white shadow-xs">
                <GraduationCap className="h-4 w-4" />
              </div>
            )}
            {!collapsed && (
              <span className="truncate font-display text-lg font-extrabold tracking-tight text-[#423243]">
                SIAS<span className="text-[#8B748C]">.</span>
              </span>
            )}
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu"
              className="rounded-xl p-1.5 text-[#756276] hover:bg-[#E4DAE2] hover:text-[#423243]"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              className="hidden rounded-xl p-1.5 text-[#756276] hover:bg-[#E4DAE2] hover:text-[#423243] md:inline-flex"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* User / Operator Profile Block (matches reference image avatar card) */}
        {!collapsed ? (
          <div className="mx-3 mb-2 flex items-center gap-3 rounded-2xl bg-[#E4DAE2]/65 px-3 py-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#8B748C] font-display text-xs font-bold text-white shadow-xs">
              {operatorInitials || 'OP'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold leading-tight text-[#423243]">
                {displayOperator}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#756276]">
                Admin/Guru · {adminSession.username}
              </p>
            </div>
          </div>
        ) : (
          <div className="mb-2 flex justify-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8B748C] font-display text-xs font-bold text-white">
              {operatorInitials || 'OP'}
            </div>
          </div>
        )}

        {/* All 9 Navigation Items — Zero-scroll fit with smooth gliding active pill */}
        <nav
          className={`flex-1 py-1 ${collapsed ? 'px-2' : 'pl-3 pr-0'}`}
          aria-label="Menu Utama"
        >
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <li key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={`relative flex w-full items-center gap-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                      collapsed
                        ? 'justify-center rounded-xl px-2'
                        : 'rounded-l-full pl-3.5 pr-3'
                    } ${
                      isActive
                        ? 'font-semibold text-[#423243]'
                        : 'text-[#6A576B] hover:text-[#423243]'
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId={glideLayoutId}
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 34,
                        }}
                        className={`absolute inset-0 ${
                          collapsed
                            ? 'rounded-xl bg-[#FAF8F5] shadow-xs'
                            : 'rounded-l-full bg-[#FAF8F5] shadow-[0_2px_10px_rgba(66,50,67,0.06)]'
                        }`}
                      />
                    )}
                    <Icon
                      className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 ${
                        isActive ? 'text-[#6D546E] scale-105' : 'text-[#756276]'
                      }`}
                    />
                    {!collapsed && (
                      <span className="relative z-10 flex flex-1 items-center justify-between gap-2 truncate">
                        <span className="truncate">{item.label}</span>
                        {item.id === 'parent-portal' && pendingParentLeavesCount > 0 && (
                          <span className="rounded-full bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                            {pendingParentLeavesCount}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Compact Sidebar Footer + Logout */}
        {!collapsed ? (
          <div className="shrink-0 border-t border-[#D5C6D3]/70 px-3 py-2.5 space-y-2 text-[11px] text-[#756276]">
            <div className="px-1">
              <p className="truncate font-semibold text-[#423243]">
                TA {settings.activeAcademicYear} · Sem {settings.activeSemester}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Admin / Guru</span>
            </button>
          </div>
        ) : (
          <div className="shrink-0 border-t border-[#D5C6D3]/70 p-2 flex justify-center">
            <button
              type="button"
              onClick={onLogout}
              title="Keluar Admin / Guru"
              aria-label="Keluar Admin / Guru"
              className="rounded-xl p-2 text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const firstName = displayOperator.split(' ')[0].toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#FAF8F5] text-[#423243]">
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 md:block no-print ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer — Transparent click-outside backdrop (no blur or darkening) */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden no-print">
            <div
              className="fixed inset-0 bg-transparent"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="relative z-10 w-64 max-w-[80vw] border-r border-[#D5C6D3] shadow-lg"
            >
              {renderSidebarContent(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#FAF8F5]">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5DAE4]/80 bg-[#FAF8F5] px-4 sm:px-6 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="rounded-xl border border-[#D5C6D3] bg-[#ECE4EB]/60 p-2 text-[#423243] hover:bg-[#ECE4EB] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-lg font-bold tracking-tight text-[#423243] sm:text-xl">
                {activePage === 'dashboard'
                  ? `HALO, ${firstName}!`
                  : PAGE_TITLES[activePage]}
              </h1>
              <div className="hidden items-center gap-2 text-xs text-[#756276] sm:flex">
                <span className="truncate">{settings.schoolName}</span>
                {settings.schoolLevel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="whitespace-nowrap">Jenjang {settings.schoolLevel}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">TA {settings.activeAcademicYear}</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">Semester {settings.activeSemester}</span>
              </div>
            </div>
          </div>

          {/* Right Header Controls: Pill Search + Offline/PWA */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#756276]" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Cari siswa atau kelas..."
                className="w-56 lg:w-64 rounded-full border border-[#D5C6D3] bg-[#ECE4EB]/55 py-1.5 pl-9 pr-4 text-xs text-[#423243] placeholder:text-[#8E7A8F] focus:border-[#8B748C] focus:bg-white focus:outline-none transition-colors"
              />

              <AnimatePresence>
                {searchFocused && globalQuery.trim() && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-[#D5C6D3] bg-[#FAF8F5] p-2 shadow-xl"
                  >
                    {!hasQuickResults ? (
                      <p className="px-3 py-2 text-xs text-[#756276]">
                        Tidak ada siswa atau kelas yang cocok.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {quickResults.classes.length > 0 && (
                          <div>
                            <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8B748C]">
                              Kelas
                            </p>
                            {quickResults.classes.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onMouseDown={() => {
                                  setGlobalQuery('');
                                  onNavigate('classes');
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-[#ECE4EB]"
                              >
                                <span className="font-semibold text-[#423243]">{c.name}</span>
                                <span className="text-[#756276]">{c.homeroomTeacher}</span>
                              </button>
                            ))}
                          </div>
                        )}
                        {quickResults.students.length > 0 && (
                          <div>
                            <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8B748C]">
                              Siswa
                            </p>
                            {quickResults.students.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onMouseDown={() => {
                                  setGlobalQuery('');
                                  onNavigate('students');
                                }}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-[#ECE4EB]"
                              >
                                <span className="truncate font-semibold text-[#423243]">
                                  {s.fullName}
                                </span>
                                <span className="font-mono text-[11px] text-[#756276]">
                                  {s.nis}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <OfflineBanner />
            <PWAInstallButton />
            <button
              type="button"
              onClick={onLogout}
              title="Keluar dari sesi Admin / Guru"
              className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-[1360px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
