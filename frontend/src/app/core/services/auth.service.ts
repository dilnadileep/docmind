import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import {
  ApiErrorResponse,
  LoginRequest,
  LogoutRequest,
  MessageResponse,
  RefreshRequest,
  RegisterRequest,
  RegistrationInfoResponse,
  TokenResponse,
  User,
} from '../models/auth.model';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = API_CONFIG.baseUrl;

  getRegistrationInfo(): Observable<RegistrationInfoResponse> {
    return this.http.get<RegistrationInfoResponse>(`${this.baseUrl}/auth/registration-info`);
  }

  register(payload: RegisterRequest): Observable<User> {
    return this.http.post<User>(`${this.baseUrl}/auth/register`, payload);
  }

  login(payload: LoginRequest): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/login`, payload);
  }

  refresh(payload: RefreshRequest): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/refresh`, payload);
  }

  logout(payload: LogoutRequest): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.baseUrl}/auth/logout`, payload);
  }

  getCurrentUser(): Observable<User> {
    return this.http.get<User>(`${this.baseUrl}/users/me`);
  }

  updateProfile(fullName: string): Observable<User> {
    return this.http.patch<User>(`${this.baseUrl}/users/me`, {
      full_name: fullName,
    });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${this.baseUrl}/users/me/change-password`, {
      current_password: currentPassword,
      new_password: newPassword,
    });
  }

  deleteAccount(password: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/users/me`, {
      body: { password },
    });
  }
}

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Unable to reach the server. Please check your connection and try again.';
    }
    const body = error.error as ApiErrorResponse | string | null;
    if (typeof body === 'string' && body.trim().length > 0) {
      return body;
    }
    if (body && typeof body === 'object' && 'detail' in body) {
      if (typeof body.detail === 'string' && body.detail.trim().length > 0) {
        return body.detail;
      }
      if (Array.isArray(body.detail) && body.detail.length > 0) {
        const firstMsg = body.detail[0]?.msg;
        if (typeof firstMsg === 'string' && firstMsg.trim().length > 0) {
          return firstMsg;
        }
      }
    }
  }
  return fallback;
}
