import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { DialogA11yDirective } from '../../directives/dialog-a11y.directive';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [DialogA11yDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="modal-backdrop" role="presentation" (click)="onBackdropClick()">
      <div
        class="modal-card"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        appDialogA11y
        (escapePressed)="onBackdropClick()"
        [attr.aria-labelledby]="'confirm-dialog-title'"
        (click)="$event.stopPropagation()"
      >
        <h2 id="confirm-dialog-title">{{ title() }}</h2>
        <p class="modal-message">{{ message() }}</p>
        <div class="modal-actions">
          <button
            type="button"
            class="btn-secondary"
            (click)="cancelled.emit()"
            [disabled]="busy()"
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn-danger"
            (click)="confirmed.emit()"
            [disabled]="busy()"
          >
            {{ busy() ? 'Deleting...' : confirmLabel() }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        z-index: 50;
      }

      .modal-card {
        width: 100%;
        max-width: 420px;
        background: #ffffff;
        border-radius: 12px;
        padding: 1.5rem;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.2);
      }

      .modal-card h2 {
        margin: 0 0 0.5rem;
        font-size: 1.15rem;
        color: #0f172a;
      }

      .modal-message {
        margin: 0 0 1.25rem;
        color: #475569;
        font-size: 0.92rem;
      }

      .modal-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.65rem;
      }

      .btn-danger {
        padding: 0.5rem 0.95rem;
        border: 0;
        border-radius: 8px;
        background: #dc2626;
        color: #ffffff;
        font-size: 0.9rem;
        font-weight: 600;
        cursor: pointer;
      }

      .btn-danger:hover:not(:disabled) {
        background: #b91c1c;
      }

      .btn-danger:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input<string>('Confirm');
  readonly busy = input<boolean>(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  onBackdropClick(): void {
    if (!this.busy()) {
      this.cancelled.emit();
    }
  }
}
