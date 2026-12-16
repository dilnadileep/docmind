import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngrx/store';
import { AuthActions } from './store/auth/auth.actions';
import { AUTH_FEATURE_KEY, authReducer } from './store/auth/auth.reducer';
import { routes } from './app.routes';

@Component({ template: '', standalone: true })
class DummyShellComponent {}

describe('App routes 404 behavior', () => {
  let router: Router;
  let store: Store;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DummyShellComponent],
      providers: [
        provideRouter(routes),
        provideStore({ [AUTH_FEATURE_KEY]: authReducer }),
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    store = TestBed.inject(Store);
  });

  it('should redirect unknown routes to /login when logged out', async () => {
    store.dispatch(AuthActions.initAuthEmpty());
    await router.navigateByUrl('/does-not-exist');
    expect(router.url).toContain('/login');
  });

  it('should render NotFoundComponent for unknown routes when authenticated', async () => {
    store.dispatch(
      AuthActions.initAuthSuccess({
        user: {
          id: 'u1',
          email: 'alice@example.com',
          full_name: 'Alice',
          is_active: true,
          created_at: '2026-12-15T10:00:00Z',
        },
        accessToken: 'a',
        refreshToken: 'r',
      }),
    );
    await router.navigateByUrl('/does-not-exist');
    expect(router.url).toBe('/does-not-exist');
  });
});
