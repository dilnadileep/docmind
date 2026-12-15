import { ChatMessage, Conversation } from '../../core/models/chat.model';
import { ChatActions } from './chat.actions';
import { chatReducer } from './chat.reducer';
import { initialChatState } from './chat.state';

describe('chatReducer', () => {
  const sampleConv: Conversation = {
    id: 'conv-1',
    user_id: 'user-1',
    document_id: 'doc-1',
    title: 'Summary',
    created_at: '2026-12-15T10:00:00Z',
  };

  const assistantMsg: ChatMessage = {
    id: 'msg-2',
    conversation_id: 'conv-1',
    role: 'assistant',
    content: 'Here is a summary.',
    sources: [
      {
        chunk_id: 'c1',
        page_number: 1,
        snippet: 'Summary text',
        score: 0.85,
      },
    ],
    created_at: '2026-12-15T10:00:02Z',
  };

  it('should return initial state for unknown action', () => {
    expect(chatReducer(undefined, { type: 'Unknown' })).toEqual(initialChatState);
  });

  it('should reset state on initChatPage and resetChatState', () => {
    const initialized = chatReducer(
      initialChatState,
      ChatActions.initChatPage({ documentId: 'doc-1', conversationId: null }),
    );
    expect(initialized.documentId).toBe('doc-1');
    expect(initialized.loadingDocument).toBeTrue();
    expect(initialized.loadingConversations).toBeTrue();

    const reset = chatReducer(initialized, ChatActions.resetChatState());
    expect(reset).toEqual(initialChatState);
  });

  it('should ignore stale loadConversationsSuccess from a previous document', () => {
    const active = chatReducer(
      initialChatState,
      ChatActions.initChatPage({ documentId: 'doc-2', conversationId: null }),
    );

    const afterStale = chatReducer(
      active,
      ChatActions.loadConversationsSuccess({
        documentId: 'doc-1',
        conversations: [sampleConv],
        routeConversationId: null,
      }),
    );

    expect(afterStale.conversations).toEqual([]);
    expect(afterStale.selectedConversationId).toBeNull();
  });

  it('should append optimistic user message on sendQuestion and replace/append on success', () => {
    const initialized = chatReducer(
      initialChatState,
      ChatActions.initChatPage({ documentId: 'doc-1', conversationId: null }),
    );

    const sending = chatReducer(
      initialized,
      ChatActions.sendQuestion({ documentId: 'doc-1', question: 'Summarize this' }),
    );
    expect(sending.sending).toBeTrue();
    expect(sending.messages.length).toBe(1);
    expect(sending.messages[0].role).toBe('user');
    expect(sending.messages[0].content).toBe('Summarize this');

    const succeeded = chatReducer(
      sending,
      ChatActions.sendQuestionSuccess({
        documentId: 'doc-1',
        question: 'Summarize this',
        conversationId: 'conv-1',
        createdConversation: { ...sampleConv, title: null },
        assistantMessage: assistantMsg,
      }),
    );

    expect(succeeded.sending).toBeFalse();
    expect(succeeded.selectedConversationId).toBe('conv-1');
    expect(succeeded.conversations[0].title).toBe('Summarize this');
    expect(succeeded.messages.length).toBe(2);
    expect(succeeded.messages[1]).toEqual(assistantMsg);
  });

  it('should keep optimistic question and set lastFailedQuestion on 502 unavailable failure', () => {
    const initialized = chatReducer(
      initialChatState,
      ChatActions.initChatPage({ documentId: 'doc-1', conversationId: 'conv-1' }),
    );
    const sending = chatReducer(
      initialized,
      ChatActions.sendQuestion({ documentId: 'doc-1', question: 'Retry me' }),
    );

    const failed = chatReducer(
      sending,
      ChatActions.sendQuestionFailure({
        documentId: 'doc-1',
        conversationId: 'conv-1',
        createdConversation: null,
        question: 'Retry me',
        error: {
          kind: 'unavailable',
          message: 'The AI service is temporarily unavailable, please try again',
        },
      }),
    );

    expect(failed.sending).toBeFalse();
    expect(failed.messages.length).toBe(1);
    expect(failed.lastFailedQuestion).toBe('Retry me');
    expect(failed.error?.kind).toBe('unavailable');

    const retrying = chatReducer(
      failed,
      ChatActions.retryLastQuestion({ documentId: 'doc-1' }),
    );
    expect(retrying.sending).toBeTrue();
    expect(retrying.messages.length).toBe(1);
  });

  it('should switch to newest remaining conversation or empty state when deleting', () => {
    const conv2: Conversation = { ...sampleConv, id: 'conv-2', title: 'Older' };
    const populated = {
      ...initialChatState,
      documentId: 'doc-1',
      conversations: [sampleConv, conv2],
      selectedConversationId: 'conv-1',
      messages: [assistantMsg],
    };

    const afterFirstDelete = chatReducer(
      populated,
      ChatActions.deleteConversationSuccess({ conversationId: 'conv-1' }),
    );
    expect(afterFirstDelete.selectedConversationId).toBe('conv-2');
    expect(afterFirstDelete.messages).toEqual([]);

    const afterSecondDelete = chatReducer(
      afterFirstDelete,
      ChatActions.deleteConversationSuccess({ conversationId: 'conv-2' }),
    );
    expect(afterSecondDelete.selectedConversationId).toBeNull();
    expect(afterSecondDelete.conversations).toEqual([]);
  });
});
