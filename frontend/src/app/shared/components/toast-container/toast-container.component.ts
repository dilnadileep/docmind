import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast-region" aria-live="polite" aria-atomic="false">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="toast-item"
          [class.toast-error]="toast.variant === 'error'"
          [class.toast-success]="toast.variant === 'success'"
          [attr.role]="toast.variant === 'error' ? 'alert' : 'status'"
        >
          <span class="toast-message">{{ toast.message }}</span>
          <button
            type="button"
            class="toast-close"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast-region {
        position: fixed;
        top: 1rem;
        right: 1rem;
        z-index: 100;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        max-width: 380px;
        width: calc(100vw - 2rem);
        pointer-events: none;
      }

      .toast-item {
        pointer-events: auto;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.75rem 1rem;
        border-radius: 10px;
        background: var(--bg-surface, #ffffff);
        color: var(--text-primary, #0f172a);
        border: 1px solid var(--border-color, #cbd5e1);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
        font-size: 0.9rem;
      }

      .toast-error {
        background: #fef2f2;
        color: #991b1b;
        border-color: #fecaca;
      }

      .toast-success {
        background: #f0fdf4;
        color: #166534;
        border-color: #bbf7d0;
      }

      .toast-close {
        border: 0;
        background: transparent;
        color: inherit;
        font-size: 1.2rem;
        line-height: 1;
        cursor: pointer;
        padding: 0.1rem 0.25rem;
      }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
