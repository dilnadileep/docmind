import { AsyncPipe } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { AuthService } from '../../../core/services/auth.service';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { AuthActions } from '../../../store/auth/auth.actions';
import { selectAuthError, selectAuthLoading } from '../../../store/auth/auth.selectors';

export const passwordsMatchValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const password = control.get('password')?.value as string | undefined;
  const confirmPassword = control.get('confirmPassword')?.value as string | undefined;
  if (!password || !confirmPassword) {
    return null;
  }
  return password === confirmPassword ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    RouterLink,
    AlertBannerComponent,
    LoadingSpinnerComponent,
  ],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css',
})
export class RegisterComponent implements OnInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(Store);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading$ = this.store.select(selectAuthLoading);
  readonly error$ = this.store.select(selectAuthError);

  submitted = false;
  inviteRequired = false;

  readonly registerForm = this.fb.group(
    {
      name: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
      inviteCode: [''],
    },
    { validators: passwordsMatchValidator },
  );

  ngOnInit(): void {
    this.store.dispatch(AuthActions.clearError());
    this.authService
      .getRegistrationInfo()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (info) => {
          this.inviteRequired = info.invite_required;
          const inviteControl = this.registerForm.controls.inviteCode;
          if (info.invite_required) {
            inviteControl.setValidators([Validators.required]);
          } else {
            inviteControl.clearValidators();
          }
          inviteControl.updateValueAndValidity();
        },
        error: () => {
          this.inviteRequired = false;
        },
      });
  }

  ngOnDestroy(): void {
    this.store.dispatch(AuthActions.clearError());
  }

  shouldShowError(
    controlName: 'name' | 'email' | 'password' | 'confirmPassword' | 'inviteCode',
  ): boolean {
    const control = this.registerForm.controls[controlName];
    return control.invalid && (control.touched || control.dirty || this.submitted);
  }

  shouldShowMismatchError(): boolean {
    const confirmCtrl = this.registerForm.controls.confirmPassword;
    return (
      this.registerForm.hasError('passwordMismatch') &&
      (confirmCtrl.touched || confirmCtrl.dirty || this.submitted)
    );
  }

  onSubmit(): void {
    this.submitted = true;
    this.registerForm.markAllAsTouched();
    if (this.registerForm.invalid) {
      return;
    }

    const { name, email, password, inviteCode } = this.registerForm.getRawValue();
    this.store.dispatch(
      AuthActions.register({
        payload: {
          full_name: name.trim(),
          email: email.trim(),
          password,
          ...(this.inviteRequired ? { invite_code: inviteCode.trim() } : {}),
        },
      }),
    );
  }
}
