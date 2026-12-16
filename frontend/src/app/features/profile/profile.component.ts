import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import { AuthService, extractApiErrorMessage } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { AuthActions } from '../../store/auth/auth.actions';
import { selectAuthUser } from '../../store/auth/auth.selectors';
import { DeleteAccountDialogComponent } from './delete-account-dialog/delete-account-dialog.component';

export const passwordMatchValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const newPassword = control.get('newPassword')?.value as string | undefined;
  const confirmPassword = control.get('confirmPassword')?.value as string | undefined;
  if (!newPassword || !confirmPassword) {
    return null;
  }
  return newPassword === confirmPassword ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ReactiveFormsModule, AlertBannerComponent, DeleteAccountDialogComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileComponent implements OnInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(Store);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);

  readonly nameForm = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(100)]],
  });

  readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordMatchValidator },
  );

  readonly email = signal('');
  readonly savingName = signal(false);
  readonly nameSuccess = signal<string | null>(null);
  readonly nameError = signal<string | null>(null);

  readonly showPasswords = signal(false);
  readonly changingPassword = signal(false);
  readonly passwordSuccess = signal<string | null>(null);
  readonly passwordError = signal<string | null>(null);

  readonly showDeleteDialog = signal(false);
  readonly deletingAccount = signal(false);
  readonly deleteError = signal<string | null>(null);

  private userSub: Subscription | null = null;

  ngOnInit(): void {
    this.userSub = this.store.select(selectAuthUser).subscribe((user) => {
      if (user) {
        this.email.set(user.email);
        if (!this.nameForm.dirty) {
          this.nameForm.patchValue({ fullName: user.full_name ?? '' });
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.userSub?.unsubscribe();
  }

  togglePasswordVisibility(): void {
    this.showPasswords.update((current) => !current);
  }

  onSaveName(): void {
    this.nameForm.markAllAsTouched();
    const trimmed = this.nameForm.controls.fullName.value.trim();
    if (!trimmed || trimmed.length > 100) {
      return;
    }

    this.savingName.set(true);
    this.nameSuccess.set(null);
    this.nameError.set(null);

    this.authService.updateProfile(trimmed).subscribe({
      next: (user) => {
        this.savingName.set(false);
        this.nameForm.markAsPristine();
        this.store.dispatch(AuthActions.updateProfileSuccess({ user }));
        this.nameSuccess.set('Display name updated.');
        this.toastService.success('Display name updated.');
      },
      error: (err: unknown) => {
        this.savingName.set(false);
        this.nameError.set(extractApiErrorMessage(err, 'Failed to update display name.'));
      },
    });
  }

  onChangePassword(): void {
    this.passwordForm.markAllAsTouched();
    if (this.passwordForm.invalid) {
      return;
    }

    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.changingPassword.set(true);
    this.passwordSuccess.set(null);
    this.passwordError.set(null);

    this.authService.changePassword(currentPassword, newPassword).subscribe({
      next: (res) => {
        this.changingPassword.set(false);
        this.passwordSuccess.set(res.message);
        this.toastService.success('Password changed. Please log in again.');
        this.store.dispatch(AuthActions.logout());
      },
      error: (err: unknown) => {
        this.changingPassword.set(false);
        this.passwordError.set(extractApiErrorMessage(err, 'Failed to change password.'));
      },
    });
  }

  openDeleteDialog(): void {
    this.deleteError.set(null);
    this.showDeleteDialog.set(true);
  }

  closeDeleteDialog(): void {
    if (!this.deletingAccount()) {
      this.showDeleteDialog.set(false);
    }
  }

  onDeleteAccount(password: string): void {
    this.deletingAccount.set(true);
    this.deleteError.set(null);

    this.authService.deleteAccount(password).subscribe({
      next: () => {
        this.deletingAccount.set(false);
        this.showDeleteDialog.set(false);
        this.toastService.success('Account deleted.');
        this.store.dispatch(AuthActions.logout());
      },
      error: (err: unknown) => {
        this.deletingAccount.set(false);
        this.deleteError.set(extractApiErrorMessage(err, 'Failed to delete account.'));
      },
    });
  }
}
