import { useCallback, useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  DEFAULT_SETTINGS,
  db,
  ensureAppSettings,
  resetEverythingIncludingSettings,
} from './db/database';
import type {
  AppSettings,
  AttendanceRecord,
  GradeRecord,
  NavigationPage,
  SchoolClass,
  Student,
} from './types/academic';
import {
  getSavedActivePage,
  getSidebarCollapsed,
  saveActivePage,
  saveSidebarCollapsed,
} from './utils/preferences';
import { Layout } from './components/Layout';
import { ToastContainer, type ToastItem } from './components/Toast';
import { WelcomeScreen } from './components/WelcomeScreen';
import { DashboardPage } from './pages/DashboardPage';
import { ClassesPage } from './pages/ClassesPage';
import { StudentsPage } from './pages/StudentsPage';
import { AttendancePage } from './pages/AttendancePage';
import { AttendanceRecapPage } from './pages/AttendanceRecapPage';
import { GradesPage } from './pages/GradesPage';
import { ReportCardPage } from './pages/ReportCardPage';
import { SettingsPage } from './pages/SettingsPage';
import { BackupPage } from './pages/BackupPage';

export default function App() {
  const [activePage, setActivePage] = useState<NavigationPage>(() => getSavedActivePage());
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => getSidebarCollapsed());
  const [ready, setReady] = useState(false);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [grades, setGrades] = useState<GradeRecord[]>([]);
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
    ensureAppSettings()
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
    setActivePage('dashboard');
    setSidebarCollapsed(false);
    notify('success', 'Aplikasi berhasil direset dari awal. Seluruh data telah dikosongkan.');
  }, [notify]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5] text-sm text-[#756276]">
        Memuat database lokal SIAS...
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
      ) : (
      <Layout
        activePage={activePage}
        onNavigate={handleNavigate}
        sidebarCollapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleCollapse}
        settings={settings}
        students={students}
        classes={classes}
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
