import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MessageSource } from '../../../core/models/chat.model';

@Component({
  selector: 'app-message-sources',
  standalone: true,
  templateUrl: './message-sources.component.html',
  styleUrl: './message-sources.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MessageSourcesComponent {
  private readonly router = inject(Router);

  readonly documentId = input.required<string>();
  readonly sources = input.required<ReadonlyArray<MessageSource>>();

  openSource(pageNumber: number): void {
    void this.router.navigate(['/documents', this.documentId()], {
      queryParams: { page: pageNumber },
    });
  }

  formatRelevance(score: number): number {
    return Math.max(0, Math.min(100, Math.round(score * 100)));
  }
}
