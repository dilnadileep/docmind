import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Conversation } from '../../../core/models/chat.model';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-conversation-sidebar',
  standalone: true,
  imports: [DatePipe, LoadingSpinnerComponent],
  templateUrl: './conversation-sidebar.component.html',
  styleUrl: './conversation-sidebar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConversationSidebarComponent {
  readonly conversations = input.required<ReadonlyArray<Conversation>>();
  readonly selectedConversationId = input<string | null>(null);
  readonly loading = input<boolean>(false);
  readonly deletingConversationId = input<string | null>(null);

  readonly newConversation = output<void>();
  readonly selectConversation = output<string>();
  readonly deleteConversation = output<Conversation>();
}
