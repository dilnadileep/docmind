import { AsyncPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subscription, distinctUntilChanged, map, withLatestFrom } from 'rxjs';
import { Conversation } from '../../../core/models/chat.model';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { ChatActions } from '../../../store/chat/chat.actions';
import {
  selectChatConversations,
  selectChatDocument,
  selectChatError,
  selectChatLoadingConversations,
  selectChatLoadingDocument,
  selectChatLoadingMessages,
  selectChatMessages,
  selectChatSending,
  selectDeletingConversationId,
  selectLastFailedQuestion,
  selectSelectedConversationId,
} from '../../../store/chat/chat.selectors';
import { ChatInputComponent } from '../chat-input/chat-input.component';
import { ConversationSidebarComponent } from '../conversation-sidebar/conversation-sidebar.component';
import { MessageSourcesComponent } from '../message-sources/message-sources.component';

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    RouterLink,
    AlertBannerComponent,
    ConfirmDialogComponent,
    LoadingSpinnerComponent,
    ChatInputComponent,
    ConversationSidebarComponent,
    MessageSourcesComponent,
  ],
  templateUrl: './chat-page.component.html',
  styleUrl: './chat-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatPageComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(Store);

  readonly threadContainer = viewChild<ElementRef<HTMLDivElement>>('threadContainer');

  readonly document$ = this.store.select(selectChatDocument);
  readonly conversations$ = this.store.select(selectChatConversations);
  readonly selectedConversationId$ = this.store.select(selectSelectedConversationId);
  readonly messages$ = this.store.select(selectChatMessages);
  readonly loadingDocument$ = this.store.select(selectChatLoadingDocument);
  readonly loadingConversations$ = this.store.select(selectChatLoadingConversations);
  readonly loadingMessages$ = this.store.select(selectChatLoadingMessages);
  readonly sending$ = this.store.select(selectChatSending);
  readonly deletingConversationId$ = this.store.select(selectDeletingConversationId);
  readonly lastFailedQuestion$ = this.store.select(selectLastFailedQuestion);
  readonly error$ = this.store.select(selectChatError);

  readonly examplePrompts: ReadonlyArray<string> = [
    'Summarize this document',
    'What are the key points?',
    'List the main topics',
  ];

  currentDocumentId = '';
  mobileSidebarOpen = false;
  mobileInfoOpen = false;
  conversationPendingDelete: Conversation | null = null;

  private isNearBottom = true;
  private forceScrollOnNextUpdate = false;
  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    this.subscriptions.add(
      this.route.paramMap
        .pipe(
          map((params) => ({
            documentId: params.get('documentId') ?? '',
            conversationId: params.get('conversationId'),
          })),
          distinctUntilChanged(
            (a, b) =>
              a.documentId === b.documentId && a.conversationId === b.conversationId,
          ),
          withLatestFrom(this.selectedConversationId$),
        )
        .subscribe(([{ documentId, conversationId }, activeConversationId]) => {
          const docChanged = this.currentDocumentId !== documentId;
          this.currentDocumentId = documentId;
          this.mobileSidebarOpen = false;
          this.mobileInfoOpen = false;
          this.isNearBottom = true;

          if (docChanged) {
            this.store.dispatch(ChatActions.resetChatState());
            this.store.dispatch(
              ChatActions.initChatPage({ documentId, conversationId }),
            );
          } else if (conversationId && conversationId !== activeConversationId) {
            this.store.dispatch(
              ChatActions.selectConversation({ documentId, conversationId }),
            );
          } else if (!conversationId && activeConversationId !== null) {
            this.store.dispatch(ChatActions.startNewConversation());
          }
        }),
    );

    this.subscriptions.add(
      this.messages$.subscribe(() => {
        if (this.isNearBottom || this.forceScrollOnNextUpdate) {
          this.forceScrollOnNextUpdate = false;
          queueMicrotask(() => this.scrollToBottom());
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.store.dispatch(ChatActions.resetChatState());
  }

  onThreadScroll(): void {
    const el = this.threadContainer()?.nativeElement;
    if (!el) {
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.isNearBottom = distanceFromBottom <= 80;
  }

  onSelectConversation(conversationId: string): void {
    this.mobileSidebarOpen = false;
    this.isNearBottom = true;
    this.store.dispatch(
      ChatActions.selectConversation({
        documentId: this.currentDocumentId,
        conversationId,
      }),
    );
  }

  onNewConversation(): void {
    this.mobileSidebarOpen = false;
    this.store.dispatch(ChatActions.startNewConversation());
  }

  onSendQuestion(question: string): void {
    this.forceScrollOnNextUpdate = true;
    this.store.dispatch(
      ChatActions.sendQuestion({
        documentId: this.currentDocumentId,
        question,
      }),
    );
  }

  onRetryLastQuestion(): void {
    this.forceScrollOnNextUpdate = true;
    this.store.dispatch(
      ChatActions.retryLastQuestion({ documentId: this.currentDocumentId }),
    );
  }

  requestDeleteConversation(conversation: Conversation): void {
    this.conversationPendingDelete = conversation;
  }

  cancelDeleteConversation(): void {
    this.conversationPendingDelete = null;
  }

  confirmDeleteConversation(): void {
    if (!this.conversationPendingDelete) {
      return;
    }
    this.store.dispatch(
      ChatActions.deleteConversation({
        conversationId: this.conversationPendingDelete.id,
      }),
    );
    this.conversationPendingDelete = null;
  }

  toggleMobileSidebar(): void {
    this.mobileSidebarOpen = !this.mobileSidebarOpen;
    if (this.mobileSidebarOpen) {
      this.mobileInfoOpen = false;
    }
  }

  toggleMobileInfo(): void {
    this.mobileInfoOpen = !this.mobileInfoOpen;
    if (this.mobileInfoOpen) {
      this.mobileSidebarOpen = false;
    }
  }

  private scrollToBottom(): void {
    const el = this.threadContainer()?.nativeElement;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }
}
