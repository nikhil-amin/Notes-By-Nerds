import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';

import { UserService } from './user.service';

function fakeToken(exp: number) {
  const payload = btoa(JSON.stringify({ _id: 'abc', exp })).replace(/=+$/, '');
  return `header.${payload}.signature`;
}

describe('UserService', () => {
  let service: UserService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    service = TestBed.inject(UserService);
  });

  it('is signed out with no token', () => {
    expect(service.isLoggedIn()).toBe(false);
    expect(service.loggedIn()).toBe(false);
  });

  it('is signed in with a token that has not expired', () => {
    service.setToken(fakeToken(Date.now() / 1000 + 3600));
    expect(service.isLoggedIn()).toBe(true);
    expect(service.loggedIn()).toBe(true);
  });

  it('is signed out once the token has expired', () => {
    service.setToken(fakeToken(Date.now() / 1000 - 60));
    expect(service.isLoggedIn()).toBe(false);
  });

  it('treats a broken token as signed out', () => {
    localStorage.setItem('token', 'not-a-jwt');
    expect(service.isLoggedIn()).toBe(false);
  });

  it('forgets the token on sign out', () => {
    service.setToken(fakeToken(Date.now() / 1000 + 3600));
    service.deleteToken();
    expect(service.getToken()).toBeNull();
    expect(service.loggedIn()).toBe(false);
  });
});
