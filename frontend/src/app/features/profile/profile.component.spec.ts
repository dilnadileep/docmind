import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideStore } from '@ngrx/store';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { AUTH_FEATURE_KEY, authReducer } from '../../store/auth/auth.reducer';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let component: ProfileComponent;
  let authServiceSpy: jasmine.SpyObj<AuthService>;

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj<AuthService>('AuthService', [
      'updateProfile',
      'changePassword',
      'deleteAccount',
    ]);
    authServiceSpy.changePassword.and.returnValue(of({ message: 'Changed' }));

    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideStore({ [AUTH_FEATURE_KEY]: authReducer }),
        { provide: AuthService, useValue: authServiceSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should require valid current, min-8 new, and matching confirm password', () => {
    expect(component.passwordForm.invalid).toBeTrue();

    component.passwordForm.setValue({
      currentPassword: 'OldPassword1!',
      newPassword: 'short',
      confirmPassword: 'short',
    });
    expect(component.passwordForm.controls.newPassword.hasError('minlength')).toBeTrue();
    expect(component.passwordForm.invalid).toBeTrue();

    component.passwordForm.setValue({
      currentPassword: 'OldPassword1!',
      newPassword: 'NewStrongPassword1!',
      confirmPassword: 'DifferentPassword1!',
    });
    expect(component.passwordForm.hasError('passwordMismatch')).toBeTrue();
    expect(component.passwordForm.invalid).toBeTrue();

    component.passwordForm.setValue({
      currentPassword: 'OldPassword1!',
      newPassword: 'NewStrongPassword1!',
      confirmPassword: 'NewStrongPassword1!',
    });
    expect(component.passwordForm.valid).toBeTrue();
  });

  it('should toggle password visibility on change-password fields', () => {
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('#current-password') as HTMLInputElement;
    const toggleBtn = host.querySelector('.card-title-row button') as HTMLButtonElement;
    expect(input.type).toBe('password');

    toggleBtn.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
  });

  it('should clear loading state and render error immediately on wrong current password', () => {
    authServiceSpy.changePassword.and.returnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { detail: 'Current password is incorrect' },
          }),
      ),
    );

    component.passwordForm.setValue({
      currentPassword: 'WrongPassword1!',
      newPassword: 'NewStrongPassword1!',
      confirmPassword: 'NewStrongPassword1!',
    });
    component.onChangePassword();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(component.changingPassword()).toBeFalse();
    expect(host.textContent).toContain('Current password is incorrect');
    expect(host.textContent).not.toContain('Updating...');
  });
});
