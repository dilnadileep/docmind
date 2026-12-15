import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action, Store, provideStore } from '@ngrx/store';
import { Observable, Subject, of, throwError } from 'rxjs';
import { ChatMessage, Conversation } from '../../core/models/chat.model';
import { ChatService } from '../../core/services/chat.service';
import { DocumentsService } from '../../core/services/documents.service';
import { ChatActions } from './chat.actions';
import { ChatEffects } from './chat.effects';
import { CHAT_FEATURE_KEY, chatReducer } from './chat.reducer';

describe('ChatEffects', () => {
  let effects: ChatEffects;
  let actions$: Subject<Action>;
  let store: Store;
  let router: Router;
  let chatServiceSpy: jasmine.SpyObj<ChatService>;
  let documentsServiceSpy: jasmine.SpyObj<DocumentsService>;

  const sampleConv: Conversation = {
    id: 'conv-1',
    user_id: 'user-1',
    document_id: 'doc-1',
    title: null,
    created_at: '2026-12-15T10:00:00Z',
  };

  const assistantReply: ChatMessage = {
    id: 'msg-2',
    conversation_id: 'conv-1',
    role: 'assistant',
    content: 'Grounded answer.',
    sources: [],
    created_at: '2026-12-15T10:00:02Z',
  };

  beforeEach(() => {
    actions$ = new Subject<Action>();
    chatServiceSpy = jasmine.createSpyObj<ChatService>('ChatService', [
      'listConversations',
      'createConversation',
      'getMessages',
      'sendQuestion',
      'deleteConversation',
    ]);
    documentsServiceSpy = jasmine.createSpyObj<DocumentsService>('DocumentsService', [
      'getDocument',
    ]);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideStore({ [CHAT_FEATURE_KEY]: chatReducer }),
        provideMockActions((): Observable<Action> => actions$.asObservable()),
        { provide: ChatService, useValue: chatServiceSpy },
        { provide: DocumentsService, useValue: documentsServiceSpy },
        ChatEffects,
      ],
    });

    effects = TestBed.inject(ChatEffects);
    store = TestBed.inject(Store);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  it('should lazily create a conversation then send the question when none is selected', () => {
    store.dispatch(ChatActions.initChatPage({ documentId: 'doc-1', conversationId: null }));
    chatServiceSpy.createConversation.and.returnValue(of(sampleConv));
    chatServiceSpy.sendQuestion.and.returnValue(of(assistantReply));

    const emitted: Action[] = [];
    const sub = effects.sendOrRetryQuestion$.subscribe((action) => emitted.push(action));

    actions$.next(ChatActions.sendQuestion({ documentId: 'doc-1', question: 'Summarize' }));

    expect(chatServiceSpy.createConversation).toHaveBeenCalledWith('doc-1');
    expect(chatServiceSpy.sendQuestion).toHaveBeenCalledWith('conv-1', {
      question: 'Summarize',
    });
    expect(emitted).toEqual([
      ChatActions.sendQuestionSuccess({
        documentId: 'doc-1',
        question: 'Summarize',
        conversationId: 'conv-1',
        createdConversation: sampleConv,
        assistantMessage: assistantReply,
      }),
    ]);

    sub.unsubscribe();
  });

  it('should handle 502 error and allow retry without duplicating conversation creation', () => {
    store.dispatch(ChatActions.initChatPage({ documentId: 'doc-1', conversationId: 'conv-1' }));
    store.dispatch(
      ChatActions.sendQuestion({ documentId: 'doc-1', question: 'What is key?' }),
    );

    chatServiceSpy.sendQuestion.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 502 })),
    );

    const emitted: Action[] = [];
    const sub = effects.sendOrRetryQuestion$.subscribe((action) => {
      emitted.push(action);
      store.dispatch(action);
    });

    actions$.next(ChatActions.sendQuestion({ documentId: 'doc-1', question: 'What is key?' }));

    expect(emitted[0].type).toBe(ChatActions.sendQuestionFailure.type);
    const failure = emitted[0] as ReturnType<typeof ChatActions.sendQuestionFailure>;
    expect(failure.error.kind).toBe('unavailable');

    chatServiceSpy.sendQuestion.and.returnValue(of(assistantReply));
    actions$.next(ChatActions.retryLastQuestion({ documentId: 'doc-1' }));

    expect(chatServiceSpy.createConversation).not.toHaveBeenCalled();
    expect(chatServiceSpy.sendQuestion).toHaveBeenCalledTimes(2);
    expect(emitted[1].type).toBe(ChatActions.sendQuestionSuccess.type);

    sub.unsubscribe();
  });

  it('should map 429 rate limit error cleanly', () => {
    store.dispatch(ChatActions.initChatPage({ documentId: 'doc-1', conversationId: 'conv-1' }));
    chatServiceSpy.sendQuestion.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 429 })),
    );

    const emitted: Action[] = [];
    const sub = effects.sendOrRetryQuestion$.subscribe((action) => emitted.push(action));

    actions$.next(ChatActions.sendQuestion({ documentId: 'doc-1', question: 'Too fast' }));

    const failure = emitted[0] as ReturnType<typeof ChatActions.sendQuestionFailure>;
    expect(failure.error).toEqual({
      kind: 'rate_limit',
      message: 'You are sending messages too quickly, please wait a moment',
    });

    sub.unsubscribe();
  });

  it('should delete a conversation and emit deleteConversationSuccess', () => {
    chatServiceSpy.deleteConversation.and.returnValue(of(void 0));

    const emitted: Action[] = [];
    const sub = effects.deleteConversation$.subscribe((action) => emitted.push(action));

    actions$.next(ChatActions.deleteConversation({ conversationId: 'conv-1' }));

    expect(chatServiceSpy.deleteConversation).toHaveBeenCalledWith('conv-1');
    expect(emitted).toEqual([
      ChatActions.deleteConversationSuccess({ conversationId: 'conv-1' }),
    ]);

    sub.unsubscribe();
  });
});
