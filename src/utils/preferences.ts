import type { NavigationPage, ParentAuthSession } from '../types/academic';

const KEYS = {
  ACTIVE_PAGE: 'sias_active_page',
  SIDEBAR_COLLAPSED: 'sias_sidebar_collapsed',
  PARENT_SESSION: 'sias_parent_session',
};

const VALID_PAGES: NavigationPage[] = [
  'dashboard',
  'students',
  'classes',
  'attendance',
  'attendance-recap',
  'parent-portal',
  'grades',
  'report-card',
  'settings',
  'backup',
];

export function getSavedActivePage(): NavigationPage {
  try {
    const val = localStorage.getItem(KEYS.ACTIVE_PAGE) as NavigationPage | null;
    if (val && VALID_PAGES.includes(val)) return val;
  } catch {
    // ignore storage access issues
  }
  return 'dashboard';
}

export function saveActivePage(page: NavigationPage): void {
  try {
    localStorage.setItem(KEYS.ACTIVE_PAGE, page);
  } catch {
    // ignore
  }
}

export function getSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(KEYS.SIDEBAR_COLLAPSED) === 'true';
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(KEYS.SIDEBAR_COLLAPSED, String(collapsed));
  } catch {
    // ignore
  }
}

export function getParentAuthSession(): ParentAuthSession | null {
  try {
    const raw = sessionStorage.getItem(KEYS.PARENT_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ParentAuthSession;
    if (parsed && typeof parsed.studentId === 'number' && typeof parsed.nis === 'string') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveParentAuthSession(session: ParentAuthSession): void {
  try {
    sessionStorage.setItem(KEYS.PARENT_SESSION, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function clearParentAuthSession(): void {
  try {
    sessionStorage.removeItem(KEYS.PARENT_SESSION);
  } catch {
    // ignore
  }
}

export function clearPreferences(): void {
  try {
    localStorage.removeItem(KEYS.ACTIVE_PAGE);
    localStorage.removeItem(KEYS.SIDEBAR_COLLAPSED);
    sessionStorage.removeItem(KEYS.PARENT_SESSION);
  } catch {
    // ignore
  }
}
