import { TestBed } from '@angular/core/testing';

import { THEME_KEY, ThemeService } from './theme.service';

function mockSystem(dark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: dark && query.includes('dark'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
}

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-bs-theme');
  });

  function create() {
    TestBed.resetTestingModule();
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    return service;
  }

  it('follows a light device setting when nothing is saved', () => {
    mockSystem(false);
    const service = create();
    expect(service.choice()).toBeNull();
    expect(service.theme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('follows a dark device setting when nothing is saved', () => {
    mockSystem(true);
    const service = create();
    expect(service.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
  });

  it('switches theme and remembers the pick', () => {
    mockSystem(false);
    const service = create();
    service.toggle();
    TestBed.tick();
    expect(service.theme()).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('uses a saved pick over the device setting', () => {
    mockSystem(true);
    localStorage.setItem(THEME_KEY, 'light');
    const service = create();
    expect(service.theme()).toBe('light');
  });
});
