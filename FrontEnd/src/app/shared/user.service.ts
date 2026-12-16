import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { User, UserProfile } from './user.model';

const TOKEN_KEY = 'token';

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);

  /** True while a valid sign-in token is stored. Components read this to update the menu. */
  readonly loggedIn = signal(this.isLoggedIn());

  postUser(user: User) {
    return this.http.post<UserProfile>('/api/register', user);
  }

  login(authCredentials: { email: string; password: string }) {
    return this.http.post<{ token: string }>('/api/authenticate', authCredentials);
  }

  getUserProfile() {
    return this.http.get<{ status: boolean; user: UserProfile }>('/api/userProfile');
  }

  setToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
    this.loggedIn.set(this.isLoggedIn());
  }

  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  deleteToken() {
    localStorage.removeItem(TOKEN_KEY);
    this.loggedIn.set(false);
  }

  getUserPayload(): { _id: string; exp: number } | null {
    const token = this.getToken();
    if (!token) return null;
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(base64));
    } catch {
      return null;
    }
  }

  isLoggedIn(): boolean {
    const payload = this.getUserPayload();
    return !!payload && payload.exp > Date.now() / 1000;
  }
}
