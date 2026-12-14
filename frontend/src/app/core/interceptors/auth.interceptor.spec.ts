import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngrx/store';
import { AuthActions } from '../../store/auth/auth.actions';
import { AUTH_FEATURE_KEY, authReducer } from '../../store/auth/auth.reducer';
import { API_CONFIG } from '../config/api.config';
import { TokenResponse, User } from '../models/auth.model';
import { TokenStorageService } from '../services/token-storage.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let tokenStorage: TokenStorageService;
  let store: Store;
  let router: Router;

  beforeEach(() => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideStore({ [AUTH_FEATURE_KEY]: authReducer }),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    tokenStorage = TestBed.inject(TokenStorageService);
    store = TestBed.inject(Store);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpMock.verify();
    window.localStorage.clear();
  });

  it('should attach Authorization Bearer header to protected API requests', () => {
    tokenStorage.setTokens('access-token-1', 'refresh-token-1');

    http.get<User>(`${API_CONFIG.baseUrl}/users/me`).subscribe();

    const req = httpMock.expectOne(`${API_CONFIG.baseUrl}/users/me`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer access-token-1');
    req.flush({
      id: '1',
      email: 'alice@example.com',
      full_name: 'Alice',
      is_active: true,
      created_at: '2026-12-14T10:00:00Z',
    });
  });

  it('should not attach Authorization header to /auth/login or external URLs', () => {
    tokenStorage.setTokens('access-token-1', 'refresh-token-1');

    http.post(`${API_CONFIG.baseUrl}/auth/login`, { email: 'a@b.com', password: 'pw' }).subscribe();
    const loginReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/auth/login`);
    expect(loginReq.request.headers.has('Authorization')).toBeFalse();
    loginReq.flush({ access_token: 'a', refresh_token: 'r', token_type: 'bearer' });

    http.get('https://example.com/public').subscribe();
    const externalReq = httpMock.expectOne('https://example.com/public');
    expect(externalReq.request.headers.has('Authorization')).toBeFalse();
    externalReq.flush({});
  });

  it('should refresh token once on 401 and retry the original request', () => {
    tokenStorage.setTokens('expired-access', 'valid-refresh');
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();

    let resolvedUser: User | undefined;
    http.get<User>(`${API_CONFIG.baseUrl}/users/me`).subscribe((user) => {
      resolvedUser = user;
    });

    const initialReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/users/me`);
    expect(initialReq.request.headers.get('Authorization')).toBe('Bearer expired-access');
    initialReq.flush({ detail: 'Invalid or expired access token' }, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/auth/refresh`);
    expect(refreshReq.request.body).toEqual({ refresh_token: 'valid-refresh' });
    const refreshedTokens: TokenResponse = {
      access_token: 'new-access',
      refresh_token: 'new-refresh',
      token_type: 'bearer',
    };
    refreshReq.flush(refreshedTokens);

    const retryReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/users/me`);
    expect(retryReq.request.headers.get('Authorization')).toBe('Bearer new-access');
    const mockUser: User = {
      id: '1',
      email: 'alice@example.com',
      full_name: 'Alice',
      is_active: true,
      created_at: '2026-12-14T10:00:00Z',
    };
    retryReq.flush(mockUser);

    expect(resolvedUser).toEqual(mockUser);
    expect(tokenStorage.getAccessToken()).toBe('new-access');
    expect(tokenStorage.getRefreshToken()).toBe('new-refresh');
    expect(dispatchSpy).toHaveBeenCalledWith(
      AuthActions.refreshTokenSuccess({ tokens: refreshedTokens }),
    );
  });

  it('should clear session, dispatch sessionExpired, and redirect to /login if refresh fails', () => {
    tokenStorage.setTokens('expired-access', 'revoked-refresh');
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    let receivedStatus: number | undefined;
    http.get<User>(`${API_CONFIG.baseUrl}/users/me`).subscribe({
      error: (err: { status?: number }) => {
        receivedStatus = err.status;
      },
    });

    const initialReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/users/me`);
    initialReq.flush({ detail: 'Expired' }, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpMock.expectOne(`${API_CONFIG.baseUrl}/auth/refresh`);
    refreshReq.flush({ detail: 'Invalid refresh token' }, { status: 401, statusText: 'Unauthorized' });

    expect(receivedStatus).toBe(401);
    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
    expect(dispatchSpy).toHaveBeenCalledWith(AuthActions.sessionExpired());
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });
});
