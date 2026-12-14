import { Component, input } from '@angular/core';

@Component({
  selector: 'app-alert-banner',
  standalone: true,
  template: `
    <div
      class="alert"
      [class.alert-error]="variant() === 'error'"
      [class.alert-success]="variant() === 'success'"
      [attr.role]="variant() === 'error' ? 'alert' : 'status'"
    >
      {{ message() }}
    </div>
  `,
  styles: [
    `
      .alert {
        padding: 0.75rem 1rem;
        border-radius: 8px;
        font-size: 0.9rem;
        line-height: 1.4;
        margin-bottom: 1rem;
        border: 1px solid transparent;
      }

      .alert-error {
        background: #fef2f2;
        color: #991b1b;
        border-color: #fecaca;
      }

      .alert-success {
        background: #f0fdf4;
        color: #166534;
        border-color: #bbf7d0;
      }
    `,
  ],
})
export class AlertBannerComponent {
  readonly variant = input<'error' | 'success'>('error');
  readonly message = input.required<string>();
}
