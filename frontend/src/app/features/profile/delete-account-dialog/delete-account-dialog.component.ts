import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { DialogA11yDirective } from '../../../shared/directives/dialog-a11y.directive';

@Component({
  selector: 'app-delete-account-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, AlertBannerComponent, DialogA11yDirective],
  templateUrl: './delete-account-dialog.component.html',
  styleUrl: './delete-account-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteAccountDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly busy = input<boolean>(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  readonly form = this.fb.group({
    confirmText: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  get canConfirm(): boolean {
    const { confirmText, password } = this.form.getRawValue();
    return confirmText === 'DELETE' && password.length > 0 && !this.busy();
  }

  onConfirm(): void {
    if (!this.canConfirm) {
      return;
    }
    this.confirmed.emit(this.form.getRawValue().password);
  }

  onCancel(): void {
    if (!this.busy()) {
      this.cancelled.emit();
    }
  }
}
