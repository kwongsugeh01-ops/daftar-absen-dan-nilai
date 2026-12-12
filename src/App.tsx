import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { isD1Active, type ParentPortalPayload } from './db/d1Client';
import {
  clearLocalWorkspaceCache,
  DEFAULT_SETTINGS,
  db,
  initAppStartup,
  loadAdminWorkspaceData,
  logoutAdminUser,
  logoutParentStudent,
  resetEverythingIncludingSettings,
} from './db/database';
import type {
  AdminAuthSession,
  AppSettings,
  AttendanceRecord,
  GradeRecord,
  NavigationPage,
  ParentAuthSession,
  ParentLeaveRequest,
  PublicSchoolInfo,
  SchoolClass,
  Student,
} from './types/academic';
import {
  getSavedActivePage,
  getSidebarCollapsed,
  saveActivePage,
  saveSidebarCollapsed,
} from './utils/preferences';
import { AdminLoginScreen } from './components/AdminLoginScreen';
import { Layout } from './components/Layout';
import { ParentPortalStandalone } from './components/ParentPortalStandalone';
import { ToastContainer, type ToastItem } from './components/Toast';
import { WelcomeScreen } from './components/WelcomeScreen';
import { DashboardPage } from './pages/DashboardPage';
import { ClassesPage } from './pages/ClassesPage';
import { StudentsPage } from './pages/StudentsPage';
import { AttendancePage } from './pages/AttendancePage';
import { AttendanceRecapPage } from './pages/AttendanceRecapPage';
import { ParentPortalPage } from './pages/ParentPortalPage';
import { GradesPage } from './pages/GradesPage';
import { ReportCardPage } from './pages/ReportCardPage';
import { SettingsPage } from './pages/SettingsPage';
import { BackupPage } from './pages/BackupPage';

function isParentPortalUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const portal = params.get('portal') || params.get('mode');
  return portal === 'wali-murid';
}

const DEFAULT_PUBLIC_INFO: PublicSchoolInfo = {
  schoolName: '',
  schoolLevel: undefined,
  schoolAddress: '',
  schoolLogo: '',
  activeAcademicYear: DEFAULT_SETTINGS.activeAcademicYear,
  activeSemester: DEFAULT_SETTINGS.activeSemester,
  onboardingCompleted: false,
  parentPortalEnabled: true,
  autoSyncParentLeave: true,
  hasParentAccessCode: false,
  adminConfigured: false,
  adminUsername: '',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavigationPage>(() => getSavedActivePage());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => getSidebarCollapsed());
  const [standaloneParentMode, setStandaloneParentMode] = useState<boolean>(() =>
    isParentPortalUrl()
  );

  const [publicInfo, setPublicInfo] = useState<PublicSchoolInfo>(DEFAULT_PUBLIC_INFO);
  const [adminSession, setAdminSession] = useState<AdminAuthSession | null>(null);
  const [parentSession, setParentSession] = useState<ParentAuthSession | null>(null);
  const [parentPortalData, setParentPortalData] = useState<ParentPortalPayload | null>(null);
  const [ready, setReady] = useState(false);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
  const [parentLeaves, setParentLeaves] = useState<ParentLeaveRequest[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let mounted = true;
    initAppStartup()
      .then((startup) => {
        if (mounted) {
          setPublicInfo(startup.publicInfo);
          setReady(true);
        }
      })
      .catch(() => {
        if (mounted) setReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!adminSession) return;

    const subClasses = liveQuery(() => db.classes.toArray()).subscribe({
      next: (rows) => setClasses(rows),
    });
    const subStudents = liveQuery(() => db.students.toArray()).subscribe({
      next: (rows) => setStudents(rows),
    });
    const subAttendance = liveQuery(() => db.attendance.toArray()).subscribe({
      next: (rows) => setAttendance(rows),
    });
    const subGrades = liveQuery(() => db.grades.toArray()).subscribe({
      next: (rows) => setGrades(rows),
    });
    const subParentLeaves = liveQuery(() => db.parentLeaves.toArray()).subscribe({
      next: (rows) => setParentLeaves(rows),
    });
    const subSettings = liveQuery(() => db.settings.get('main')).subscribe({
      next: (row) => {
        if (row) setSettings(row);
      },
    });

    return () => {
      subClasses.unsubscribe();
      subStudents.unsubscribe();
      subAttendance.unsubscribe();
      subGrades.unsubscribe();
      subParentLeaves.unsubscribe();
      subSettings.unsubscribe();
    };
  }, [adminSession]);

  useEffect(() => {
    if (!adminSession) return;
    setPublicInfo((prev) => ({
      schoolName: settings.schoolName,
      schoolLevel: settings.schoolLevel,
      schoolAddress: settings.schoolAddress,
      schoolLogo: settings.schoolLogo,
      activeAcademicYear: settings.activeAcademicYear,
      activeSemester: settings.activeSemester,
      onboardingCompleted: Boolean(settings.onboardingCompleted),
      parentPortalEnabled: settings.parentPortalEnabled !== false,
      autoSyncParentLeave: settings.autoSyncParentLeave !== false,
      hasParentAccessCode: Boolean((settings.parentAccessCode ?? '').trim()),
      adminConfigured: settings.adminConfigured ?? prev.adminConfigured,
      adminUsername: settings.adminUsername || adminSession.username || prev.adminUsername,
    }));
  }, [adminSession, settings]);

  const handleNavigate = (page: NavigationPage) => {
    setActivePage(page);
    saveActivePage(page);
  };

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      saveSidebarCollapsed(next);
      return next;
    });
  };

  const handleOnboardingCompleted = useCallback(
    async (updated: AppSettings) => {
      setSettings(updated);
      setActivePage('dashboard');
      saveActivePage('dashboard');
      try {
        const startup = await initAppStartup();
        setPublicInfo(startup.publicInfo);
      } catch {
        setPublicInfo((prev) => ({
          ...prev,
          schoolName: updated.schoolName,
          schoolLevel: updated.schoolLevel,
          schoolAddress: updated.schoolAddress,
          schoolLogo: updated.schoolLogo,
          activeAcademicYear: updated.activeAcademicYear,
          activeSemester: updated.activeSemester,
          onboardingCompleted: true,
        }));
      }
      notify(
        'success',
        `Profil ${updated.schoolName} tersimpan! Silakan buat akun login Admin / Guru.`
      );
    },
    [notify]
  );

  const handleAdminAuthenticated = useCallback(async (session: AdminAuthSession) => {
    const loadedSettings = await loadAdminWorkspaceData();
    setSettings(loadedSettings);
    setAdminSession(session);
    setPublicInfo((prev) => ({
      ...prev,
      schoolName: loadedSettings.schoolName,
      schoolLevel: loadedSettings.schoolLevel,
      schoolAddress: loadedSettings.schoolAddress,
      schoolLogo: loadedSettings.schoolLogo,
      activeAcademicYear: loadedSettings.activeAcademicYear,
      activeSemester: loadedSettings.activeSemester,
      onboardingCompleted: Boolean(loadedSettings.onboardingCompleted),
      parentPortalEnabled: loadedSettings.parentPortalEnabled !== false,
      autoSyncParentLeave: loadedSettings.autoSyncParentLeave !== false,
      hasParentAccessCode: Boolean((loadedSettings.parentAccessCode ?? '').trim()),
      adminConfigured: true,
      adminUsername: loadedSettings.adminUsername || session.username,
    }));
  }, []);

  const handleAdminLogout = useCallback(async () => {
    logoutAdminUser();
    if (isD1Active()) {
      await clearLocalWorkspaceCache();
    }
    setAdminSession(null);
    setClasses([]);
    setStudents([]);
    setAttendance([]);
    setGrades([]);
    setParentLeaves([]);
    setSettings(DEFAULT_SETTINGS);
    try {
      const startup = await initAppStartup();
      setPublicInfo(startup.publicInfo);
    } catch {
      // keep last known publicInfo
    }
    notify('info', 'Anda telah keluar dari sesi Admin / Guru.');
  }, [notify]);

  const handleAdminSessionUpdated = useCallback((session: AdminAuthSession) => {
    setAdminSession(session);
    setPublicInfo((prev) => ({
      ...prev,
      adminConfigured: true,
      adminUsername: session.username,
    }));
  }, []);

  const handleResetFromStart = useCallback(async () => {
    const freshSettings = await resetEverythingIncludingSettings();
    setSettings(freshSettings);
    setAdminSession(null);
    setParentSession(null);
    setParentPortalData(null);
    setClasses([]);
    setStudents([]);
    setAttendance([]);
    setGrades([]);
    setParentLeaves([]);
    setPublicInfo(DEFAULT_PUBLIC_INFO);
    setActivePage('dashboard');
    setSidebarCollapsed(false);
    setStandaloneParentMode(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('portal');
      url.searchParams.delete('mode');
      window.history.replaceState({}, '', url.toString());
    }
    notify('success', 'Aplikasi berhasil direset dari awal. Seluruh data telah dikosongkan.');
  }, [notify]);

  const handleParentLoginSuccess = useCallback(
    (payload: ParentPortalPayload & { session: ParentAuthSession }) => {
      setParentSession(payload.session);
      setParentPortalData(payload);
    },
    []
  );

  const handleParentLogout = useCallback(() => {
    logoutParentStudent();
    setParentSession(null);
    setParentPortalData(null);
  }, []);

  const openStandaloneParentPortal = useCallback(() => {
    setStandaloneParentMode(true);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('portal', 'wali-murid');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const exitStandaloneParentPortal = useCallback(() => {
    setStandaloneParentMode(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('portal');
      url.searchParams.delete('mode');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const pendingParentLeavesCount = parentLeaves.filter(
    (l) => l.approvalStatus === 'pending'
  ).length;

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm text-[#756276]">
        Memuat database SIAS...
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {!publicInfo.onboardingCompleted ? (
        <WelcomeScreen
          initialSettings={settings}
          onCompleted={handleOnboardingCompleted}
          onNotify={notify}
        />
      ) : standaloneParentMode ? (
        <ParentPortalStandalone
          publicInfo={publicInfo}
          parentSession={parentSession}
          parentPortalData={parentPortalData}
          onLoginSuccess={handleParentLoginSuccess}
          onRefreshPortalData={setParentPortalData}
          onLogout={handleParentLogout}
          onExitStandalone={exitStandaloneParentPortal}
          onNotify={notify}
        />
      ) : !adminSession ? (
        <AdminLoginScreen
          publicInfo={publicInfo}
          onAuthenticated={handleAdminAuthenticated}
          onOpenParentPortal={openStandaloneParentPortal}
          onNotify={notify}
        />
      ) : (
        <Layout
          activePage={activePage}
          onNavigate={handleNavigate}
          sidebarCollapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          settings={settings}
          students={students}
          classes={classes}
          adminSession={adminSession}
          onLogout={handleAdminLogout}
          pendingParentLeavesCount={pendingParentLeavesCount}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'dashboard' && (
                <DashboardPage
                  classes={classes}
                  students={students}
                  attendance={attendance}
                  grades={grades}
                  parentLeaves={parentLeaves}
                  settings={settings}
                  onNavigate={handleNavigate}
                />
              )}

              {activePage === 'classes' && (
                <ClassesPage
                  classes={classes}
                  students={students}
                  settings={settings}
                  onNotify={notify}
                />
              )}

              {activePage === 'students' && (
                <StudentsPage
                  students={students}
                  classes={classes}
                  attendance={attendance}
                  grades={grades}
                  settings={settings}
                  onNavigate={handleNavigate}
                  onNotify={notify}
                />
              )}

              {activePage === 'attendance' && (
                <AttendancePage
                  classes={classes}
                  students={students}
                  attendance={attendance}
                  onNavigate={handleNavigate}
                  onNotify={notify}
                />
              )}

              {activePage === 'attendance-recap' && (
                <AttendanceRecapPage
                  classes={classes}
                  students={students}
                  attendance={attendance}
                  settings={settings}
                  onNavigate={handleNavigate}
                />
              )}

              {activePage === 'parent-portal' && (
                <ParentPortalPage
                  classes={classes}
                  students={students}
                  parentLeaves={parentLeaves}
                  settings={settings}
                  onNavigate={handleNavigate}
                  onOpenStandalone={openStandaloneParentPortal}
                  onNotify={notify}
                />
              )}

              {activePage === 'grades' && (
                <GradesPage
                  classes={classes}
                  students={students}
                  grades={grades}
                  settings={settings}
                  onNavigate={handleNavigate}
                  onNotify={notify}
                />
              )}

              {activePage === 'report-card' && (
                <ReportCardPage
                  classes={classes}
                  students={students}
                  grades={grades}
                  attendance={attendance}
                  settings={settings}
                  onNavigate={handleNavigate}
                />
              )}

              {activePage === 'settings' && (
                <SettingsPage
                  settings={settings}
                  adminSession={adminSession}
                  onAdminSessionUpdated={handleAdminSessionUpdated}
                  onNotify={notify}
                  onResetFromStart={handleResetFromStart}
                />
              )}

              {activePage === 'backup' && (
                <BackupPage
                  classes={classes}
                  students={students}
                  attendance={attendance}
                  grades={grades}
                  settings={settings}
                  onNotify={notify}
                  onResetFromStart={handleResetFromStart}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </Layout>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  );
}
