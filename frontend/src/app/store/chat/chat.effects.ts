import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import {
  catchError,
  map,
  merge,
  of,
  switchMap,
  takeUntil,
  tap,
  withLatestFrom,
} from 'rxjs';
import { ChatErrorState, Conversation } from '../../core/models/chat.model';
import { extractApiErrorMessage } from '../../core/services/auth.service';
import { ChatService } from '../../core/services/chat.service';
import { DocumentsService } from '../../core/services/documents.service';
import { ChatActions } from './chat.actions';
import {
  selectChatConversations,
  selectChatDocumentId,
  selectLastFailedQuestion,
  selectSelectedConversationId,
} from './chat.selectors';

export function mapChatError(error: unknown, fallback: string): ChatErrorState {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 502) {
      return {
        kind: 'unavailable',
        message: 'The AI service is temporarily unavailable, please try again',
      };
    }
    if (error.status === 429) {
      return {
        kind: 'rate_limit',
        message: 'You are sending messages too quickly, please wait a moment',
      };
    }
    if (error.status === 409) {
      return {
        kind: 'not_ready',
        message: 'This document is still processing',
      };
    }
    if (error.status === 404) {
      return {
        kind: 'not_found',
        message: 'Conversation or document not found',
      };
    }
  }
  return {
    kind: 'general',
    message: extractApiErrorMessage(error, fallback),
  };
}

@Injectable()
export class ChatEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly chatService = inject(ChatService);
  private readonly documentsService = inject(DocumentsService);
  private readonly router = inject(Router);

  readonly initChatPage$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.initChatPage),
      switchMap(({ documentId, conversationId }) => {
        const doc$ = this.documentsService.getDocument(documentId).pipe(
          map((document) => ChatActions.loadDocumentSuccess({ document })),
          catchError((error: unknown) =>
            of(
              ChatActions.loadDocumentFailure({
                documentId,
                error: mapChatError(error, 'Failed to load document.'),
              }),
            ),
          ),
        );

        const convs$ = this.chatService.listConversations(documentId).pipe(
          map((conversations) =>
            ChatActions.loadConversationsSuccess({
              documentId,
              conversations,
              routeConversationId: conversationId,
            }),
          ),
          catchError((error: unknown) =>
            of(
              ChatActions.loadConversationsFailure({
                documentId,
                error: mapChatError(error, 'Failed to load conversations.'),
              }),
            ),
          ),
        );

        const directMessages$ = conversationId
          ? of(ChatActions.loadMessages({ conversationId }))
          : of();

        return merge(doc$, convs$, directMessages$);
      }),
    ),
  );

  readonly loadConversationsSuccess$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.loadConversationsSuccess),
      switchMap(({ conversations, routeConversationId }) => {
        if (!routeConversationId && conversations.length > 0) {
          return of(ChatActions.loadMessages({ conversationId: conversations[0].id }));
        }
        return of();
      }),
    ),
  );

  readonly selectConversation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.selectConversation),
      tap(({ documentId, conversationId }) => {
        void this.router.navigate(['/documents', documentId, 'chat', conversationId]);
      }),
      map(({ conversationId }) => ChatActions.loadMessages({ conversationId })),
    ),
  );

  readonly startNewConversation$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(ChatActions.startNewConversation),
        withLatestFrom(this.store.select(selectChatDocumentId)),
        tap(([, documentId]) => {
          if (documentId) {
            void this.router.navigate(['/documents', documentId, 'chat']);
          }
        }),
      ),
    { dispatch: false },
  );

  readonly loadMessages$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.loadMessages),
      switchMap(({ conversationId }) =>
        this.chatService.getMessages(conversationId).pipe(
          map((messages) =>
            ChatActions.loadMessagesSuccess({ conversationId, messages }),
          ),
          catchError((error: unknown) =>
            of(
              ChatActions.loadMessagesFailure({
                conversationId,
                error: mapChatError(error, 'Failed to load messages.'),
              }),
            ),
          ),
          takeUntil(
            this.actions$.pipe(
              ofType(
                ChatActions.resetChatState,
                ChatActions.initChatPage,
                ChatActions.startNewConversation,
              ),
            ),
          ),
        ),
      ),
    ),
  );

  readonly sendOrRetryQuestion$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.sendQuestion, ChatActions.retryLastQuestion),
      withLatestFrom(
        this.store.select(selectSelectedConversationId),
        this.store.select(selectLastFailedQuestion),
      ),
      switchMap(([action, selectedConversationId, lastFailedQuestion]) => {
        const question =
          action.type === ChatActions.sendQuestion.type
            ? action.question
            : (lastFailedQuestion ?? '');

        if (!question) {
          return of();
        }

        const documentId = action.documentId;
        const cancel$ = this.actions$.pipe(
          ofType(
            ChatActions.resetChatState,
            ChatActions.initChatPage,
            ChatActions.selectConversation,
            ChatActions.startNewConversation,
          ),
        );

        const ensureConversation$ = selectedConversationId
          ? of<{ id: string; created: Conversation | null }>({
              id: selectedConversationId,
              created: null,
            })
          : this.chatService.createConversation(documentId).pipe(
              map((created) => ({ id: created.id, created })),
            );

        return ensureConversation$.pipe(
          switchMap(({ id, created }) =>
            this.chatService.sendQuestion(id, { question }).pipe(
              map((assistantMessage) =>
                ChatActions.sendQuestionSuccess({
                  documentId,
                  question,
                  conversationId: id,
                  createdConversation: created,
                  assistantMessage,
                }),
              ),
              catchError((error: unknown) =>
                of(
                  ChatActions.sendQuestionFailure({
                    documentId,
                    conversationId: id,
                    createdConversation: created,
                    question,
                    error: mapChatError(error, 'Failed to send question.'),
                  }),
                ),
              ),
            ),
          ),
          catchError((error: unknown) =>
            of(
              ChatActions.sendQuestionFailure({
                documentId,
                conversationId: selectedConversationId,
                createdConversation: null,
                question,
                error: mapChatError(error, 'Failed to start conversation.'),
              }),
            ),
          ),
          takeUntil(cancel$),
        );
      }),
    ),
  );

  readonly afterLazyCreate$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(ChatActions.sendQuestionSuccess, ChatActions.sendQuestionFailure),
        tap(({ documentId, createdConversation }) => {
          if (createdConversation) {
            void this.router.navigate(
              ['/documents', documentId, 'chat', createdConversation.id],
              { replaceUrl: true },
            );
          }
        }),
      ),
    { dispatch: false },
  );

  readonly deleteConversation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.deleteConversation),
      switchMap(({ conversationId }) =>
        this.chatService.deleteConversation(conversationId).pipe(
          map(() => ChatActions.deleteConversationSuccess({ conversationId })),
          catchError((error: unknown) =>
            of(
              ChatActions.deleteConversationFailure({
                error: mapChatError(error, 'Failed to delete conversation.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly afterDeleteConversation$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ChatActions.deleteConversationSuccess),
      withLatestFrom(
        this.store.select(selectChatDocumentId),
        this.store.select(selectSelectedConversationId),
        this.store.select(selectChatConversations),
      ),
      switchMap(([, documentId, selectedId]) => {
        if (!documentId) {
          return of();
        }
        if (selectedId) {
          void this.router.navigate(['/documents', documentId, 'chat', selectedId], {
            replaceUrl: true,
          });
          return of(ChatActions.loadMessages({ conversationId: selectedId }));
        }
        void this.router.navigate(['/documents', documentId, 'chat'], {
          replaceUrl: true,
        });
        return of();
      }),
    ),
  );
}
