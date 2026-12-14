import { Injectable } from '@angular/core';

const ACCESS_TOKEN_KEY = 'docmind_access_token';
const REFRESH_TOKEN_KEY = 'docmind_refresh_token';

@Injectable({
  providedIn: 'root',
})
export class TokenStorageService {
  getAccessToken(): string | null {
    return this.readItem(ACCESS_TOKEN_KEY);
  }

  getRefreshToken(): string | null {
    return this.readItem(REFRESH_TOKEN_KEY);
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.writeItem(ACCESS_TOKEN_KEY, accessToken);
    this.writeItem(REFRESH_TOKEN_KEY, refreshToken);
  }

  clearTokens(): void {
    this.removeItem(ACCESS_TOKEN_KEY);
    this.removeItem(REFRESH_TOKEN_KEY);
  }

  private readItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota / restricted context errors.
    }
  }

  private removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }
}
