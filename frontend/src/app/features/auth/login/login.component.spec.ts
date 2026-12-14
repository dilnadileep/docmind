import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngrx/store';
import { AuthActions } from '../../../store/auth/auth.actions';
import { AUTH_FEATURE_KEY, authReducer } from '../../../store/auth/auth.reducer';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let store: Store;

  function configureWithQueryParams(params: Record<string, string>): void {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideStore({ [AUTH_FEATURE_KEY]: authReducer }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(params),
            },
          },
        },
      ],
    });

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should validate required email and password and disable submit when invalid', () => {
    configureWithQueryParams({});
    const submitBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBeTrue();

    component.onSubmit();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Email is required.');
    expect(text).toContain('Password is required.');
  });

  it('should toggle password visibility', () => {
    configureWithQueryParams({});
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('#login-password') as HTMLInputElement;
    const toggleBtn = host.querySelector('.toggle-password-btn') as HTMLButtonElement;

    expect(input.type).toBe('password');
    toggleBtn.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(toggleBtn.textContent?.trim()).toBe('Hide');
  });

  it('should show registration success message when registered=1 query param is set', () => {
    configureWithQueryParams({ registered: '1' });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Account created, please log in',
    );
  });

  it('should dispatch login with returnUrl when valid', () => {
    configureWithQueryParams({ returnUrl: '/dashboard' });
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();

    component.loginForm.setValue({
      email: 'alice@example.com',
      password: 'Password123!',
    });
    fixture.detectChanges();

    component.onSubmit();
    expect(dispatchSpy).toHaveBeenCalledWith(
      AuthActions.login({
        payload: { email: 'alice@example.com', password: 'Password123!' },
        returnUrl: '/dashboard',
      }),
    );
  });
});
