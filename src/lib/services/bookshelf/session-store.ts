/**
 * Unfinished Bookshelf Scan Session Storage & Recovery — NU Digital Library
 * Persists in-progress scan state in browser localStorage ('nu_bookshelf_scan_session')
 * to protect user review sessions against route refresh, network loss, or PWA backgrounding.
 */

import type { BookshelfScanSession } from './types';

const STORAGE_KEY = 'nu_bookshelf_scan_session';

export function saveBookshelfSession(session: BookshelfScanSession): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify({
      ...session,
      updatedAt: Date.now(),
    });
    localStorage.setItem(STORAGE_KEY, payload);
  } catch (err) {
    console.warn('[SessionStore] Failed to persist scan session:', err);
  }
}

export function loadBookshelfSession(): BookshelfScanSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookshelfScanSession;

    // Expire sessions older than 24 hours
    if (Date.now() - parsed.updatedAt > 24 * 60 * 60 * 1000) {
      clearBookshelfSession();
      return null;
    }
    return parsed;
  } catch (err) {
    console.warn('[SessionStore] Failed to load scan session:', err);
    return null;
  }
}

export function clearBookshelfSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Safe catch
  }
}
