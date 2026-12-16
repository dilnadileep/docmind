import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="not-found-page">
      <div class="not-found-card">
        <p class="code">404</p>
        <h1>Page not found</h1>
        <p class="message">The page you are looking for does not exist or was moved.</p>
        <a routerLink="/dashboard" class="home-link">Go to Dashboard</a>
      </div>
    </section>
  `,
  styles: [
    `
      .not-found-page {
        min-height: calc(100vh - 64px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5rem 1rem;
      }

      .not-found-card {
        max-width: 420px;
        width: 100%;
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 12px;
        padding: 2rem;
        text-align: center;
      }

      .code {
        margin: 0 0 0.25rem;
        font-size: 2.5rem;
        font-weight: 800;
        color: var(--accent);
      }

      h1 {
        margin: 0 0 0.5rem;
        font-size: 1.35rem;
      }

      .message {
        margin: 0 0 1.5rem;
        color: var(--text-secondary);
        font-size: 0.94rem;
      }

      .home-link {
        display: inline-flex;
        padding: 0.6rem 1.1rem;
        border-radius: 8px;
        background: var(--accent);
        color: #ffffff;
        font-weight: 600;
        text-decoration: none;
      }

      .home-link:hover {
        background: var(--accent-hover);
      }
    `,
  ],
})
export class NotFoundComponent {}
