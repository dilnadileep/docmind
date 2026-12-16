import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngrx/store';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { AuthActions } from '../../../store/auth/auth.actions';
import { AUTH_FEATURE_KEY, authReducer } from '../../../store/auth/auth.reducer';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let store: Store;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj<AuthService>('AuthService', ['getRegistrationInfo']);
    authServiceSpy.getRegistrationInfo.and.returnValue(of({ invite_required: false }));

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        provideStore({ [AUTH_FEATURE_KEY]: authReducer }),
        { provide: AuthService, useValue: authServiceSpy },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should require all fields and disable submit button when invalid', () => {
    const submitBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;

    expect(component.registerForm.invalid).toBeTrue();
    expect(submitBtn.disabled).toBeTrue();

    component.onSubmit();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Name is required.');
    expect(text).toContain('Email is required.');
    expect(text).toContain('Password is required.');
    expect(text).toContain('Please confirm your password.');
  });

  it('should validate email format and minimum 8-character password', () => {
    component.registerForm.setValue({
      name: 'Alice',
      email: 'not-an-email',
      password: 'short',
      confirmPassword: 'short',
      inviteCode: '',
    });
    component.registerForm.markAllAsTouched();
    fixture.detectChanges();

    expect(component.registerForm.controls.email.hasError('email')).toBeTrue();
    expect(component.registerForm.controls.password.hasError('minlength')).toBeTrue();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Enter a valid email address.');
    expect(text).toContain('Password must be at least 8 characters.');
  });

  it('should fail validation when passwords do not match', () => {
    component.registerForm.setValue({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
      confirmPassword: 'DifferentPassword!',
      inviteCode: '',
    });
    component.registerForm.controls.confirmPassword.markAsTouched();
    fixture.detectChanges();

    expect(component.registerForm.hasError('passwordMismatch')).toBeTrue();
    expect(component.registerForm.invalid).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Passwords do not match.',
    );
  });

  it('should enable submit and dispatch register action when form is valid', () => {
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();

    component.registerForm.setValue({
      name: 'Alice Example',
      email: 'alice@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      inviteCode: '',
    });
    fixture.detectChanges();

    const submitBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(component.registerForm.valid).toBeTrue();
    expect(submitBtn.disabled).toBeFalse();

    component.onSubmit();
    expect(dispatchSpy).toHaveBeenCalledWith(
      AuthActions.register({
        payload: {
          full_name: 'Alice Example',
          email: 'alice@example.com',
          password: 'Password123!',
        },
      }),
    );
  });

  it('should display API error message from store', () => {
    store.dispatch(AuthActions.registerFailure({ error: 'Email already registered' }));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Email already registered',
    );
  });

  it('should require and submit invite_code when invite_required is true', () => {
    authServiceSpy.getRegistrationInfo.and.returnValue(of({ invite_required: true }));
    const inviteFixture = TestBed.createComponent(RegisterComponent);
    const inviteComp = inviteFixture.componentInstance;
    inviteFixture.detectChanges();

    expect(inviteComp.inviteRequired).toBeTrue();
    inviteComp.registerForm.setValue({
      name: 'Alice Example',
      email: 'alice@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      inviteCode: '',
    });
    expect(inviteComp.registerForm.invalid).toBeTrue();

    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();
    inviteComp.registerForm.patchValue({ inviteCode: 'INVITE-42' });
    inviteComp.onSubmit();

    expect(dispatchSpy).toHaveBeenCalledWith(
      AuthActions.register({
        payload: {
          full_name: 'Alice Example',
          email: 'alice@example.com',
          password: 'Password123!',
          invite_code: 'INVITE-42',
        },
      }),
    );
  });
});
