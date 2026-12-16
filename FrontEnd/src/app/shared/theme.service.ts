import { computed, effect, Injectable, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** Key in localStorage. index.html reads the same key before Angular starts, so keep them in step. */
export const THEME_KEY = 'nbn-theme';

/**
 * Light or dark colours for the whole site.
 * Follows the device setting until the user picks one with the switch, then remembers that pick.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media =
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  /** The device's own setting. */
  private readonly systemTheme = signal<Theme>(this.media?.matches ? 'dark' : 'light');

  /** What the user picked with the switch, or null to follow the device. */
  readonly choice = signal<Theme | null>(readChoice());

  /** The theme on screen now. */
  readonly theme = computed<Theme>(() => this.choice() ?? this.systemTheme());

  constructor() {
    this.media?.addEventListener('change', (event) => this.systemTheme.set(event.matches ? 'dark' : 'light'));

    effect(() => applyTheme(this.theme()));
  }

  toggle() {
    this.set(this.theme() === 'dark' ? 'light' : 'dark');
  }

  set(theme: Theme) {
    this.choice.set(theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage can be blocked (private mode); the pick then lasts for this visit only.
    }
  }
}

function readChoice(): Theme | null {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset['theme'] = theme;
  root.setAttribute('data-bs-theme', theme);
}
