import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  DEFAULT_SETTINGS,
  db,
  initDatabaseAndSync,
  resetEverythingIncludingSettings,
} from './db/database';
import type {
  AppSettings,
  AttendanceRecord,
  GradeRecord,
  NavigationPage,
  ParentAuthSession,
  ParentLeaveRequest,
  SchoolClass,
  Student,
} from './types/academic';
import {
  clearParentAuthSession,
  getParentAuthSession,
  getSavedActivePage,
  getSidebarCollapsed,
  saveActivePage,
  saveParentAuthSession,
  saveSidebarCollapsed,
} from './utils/preferences';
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

export default function App() {
  const [activePage, setActivePage] = useState<NavigationPage>(() => getSavedActivePage());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => getSidebarCollapsed());
  const [standaloneParentMode, setStandaloneParentMode] = useState<boolean>(() =>
    isParentPortalUrl()
  );
  const [parentSession, setParentSession] = useState<ParentAuthSession | null>(() =>
    getParentAuthSession()
  );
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
    initDatabaseAndSync()
      .then((initialSettings) => {
        if (mounted) {
          setSettings(initialSettings);
          setReady(true);
        }
      })
      .catch(() => {
        if (mounted) setReady(true);
      });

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
      mounted = false;
      subClasses.unsubscribe();
      subStudents.unsubscribe();
      subAttendance.unsubscribe();
      subGrades.unsubscribe();
      subParentLeaves.unsubscribe();
      subSettings.unsubscribe();
    };
  }, []);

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

  const handleResetFromStart = useCallback(async () => {
    const freshSettings = await resetEverythingIncludingSettings();
    setSettings(freshSettings);
    setParentSession(null);
    setActivePage('dashboard');
    setSidebarCollapsed(false);
    notify('success', 'Aplikasi berhasil direset dari awal. Seluruh data telah dikosongkan.');
  }, [notify]);

  const handleParentLoginSuccess = useCallback((session: ParentAuthSession) => {
    saveParentAuthSession(session);
    setParentSession(session);
  }, []);

  const handleParentLogout = useCallback(() => {
    clearParentAuthSession();
    setParentSession(null);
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
      {!settings.onboardingCompleted ? (
        <WelcomeScreen
          initialSettings={settings}
          onCompleted={(updated) => {
            setSettings(updated);
            setActivePage('dashboard');
            saveActivePage('dashboard');
            notify('success', `Selamat datang! Profil ${updated.schoolName} siap digunakan.`);
          }}
          onNotify={notify}
        />
      ) : standaloneParentMode ? (
        <ParentPortalStandalone
          settings={settings}
          classes={classes}
          students={students}
          attendance={attendance}
          parentLeaves={parentLeaves}
          parentSession={parentSession}
          onLoginSuccess={handleParentLoginSuccess}
          onLogout={handleParentLogout}
          onExitStandalone={exitStandaloneParentPortal}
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
