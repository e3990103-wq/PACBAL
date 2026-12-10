import { AssessmentSheet, SchoolLinesConfig } from '../types/pacbal';

const STORAGE_PREFIX = 'pacbal_centre_workspace_v1_';
const BASE_URL_STORAGE_KEY = 'pacbal_share_base_url_v1';

export interface StoredCenterWorkspace {
  centreId: string;
  schoolConfig: SchoolLinesConfig;
  academicYear: string;
  customYears: string[];
  sheets: AssessmentSheet[];
  updatedAt: string;
}

export function generateCentreId(): string {
  const timePart = Date.now().toString(36);
  const randPart = Math.random().toString(36).slice(2, 7);
  return `centre_${timePart}_${randPart}`;
}

export function isDevPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('ais-dev-');
}

export function getDefaultShareBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }
  return origin;
}

export function getSavedShareBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(BASE_URL_STORAGE_KEY);
    if (saved && /^https?:\/\/.+/.test(saved.trim())) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore storage errors
  }
  return getDefaultShareBaseUrl();
}

export function saveShareBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined' && /^https?:\/\/.+/.test(cleaned)) {
    try {
      window.localStorage.setItem(BASE_URL_STORAGE_KEY, cleaned);
    } catch {
      // Ignore storage errors
    }
  }
  return cleaned || getDefaultShareBaseUrl();
}

export function getInitialShareUrl(): string {
  const base = getSavedShareBaseUrl();
  return `${base}/#inici=nou-centre`;
}

export function getCentreBookmarkUrl(centreId: string, customBaseUrl?: string): string {
  const base = (customBaseUrl || getSavedShareBaseUrl()).replace(/\/+$/, '');
  return `${base}/#centre=${encodeURIComponent(centreId)}`;
}

export function getLocalTestCentreUrl(centreId: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}#centre=${encodeURIComponent(centreId)}`;
}

export function readUrlMode(): { isNewCentreOnboarding: boolean; centreId: string | null } {
  if (typeof window === 'undefined') {
    return { isNewCentreOnboarding: false, centreId: null };
  }
  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.replace(/^#/, '');
  const hashParams = new URLSearchParams(hashRaw);

  const inici = hashParams.get('inici') || searchParams.get('inici');
  const centre = hashParams.get('centre') || searchParams.get('centre');

  return {
    isNewCentreOnboarding: inici === 'nou-centre',
    centreId: centre && /^[a-zA-Z0-9_-]{3,64}$/.test(centre) ? centre : null,
  };
}

export function setUrlCentreId(centreId: string): void {
  if (typeof window === 'undefined') return;
  const nextUrl = `${window.location.pathname}#centre=${encodeURIComponent(centreId)}`;
  window.history.replaceState(null, '', nextUrl);
}

export function clearUrlMode(): void {
  if (typeof window === 'undefined') return;
  window.history.replaceState(null, '', window.location.pathname);
}

export function loadCenterFromLocalStorage(centreId: string): StoredCenterWorkspace | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${centreId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCenterWorkspace;
    if (!parsed || !parsed.schoolConfig || !Array.isArray(parsed.sheets)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCenterToLocalStorage(data: StoredCenterWorkspace): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${data.centreId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors silently
  }
}
