import { createFeature, createReducer, on } from '@ngrx/store';
import { ChatMessage, Conversation } from '../../core/models/chat.model';
import { ChatActions } from './chat.actions';
import { ChatState, initialChatState } from './chat.state';

export const CHAT_FEATURE_KEY = 'chat';

function upsertConversation(
  conversations: ReadonlyArray<Conversation>,
  created: Conversation | null,
  conversationId: string,
  question: string,
): ReadonlyArray<Conversation> {
  const autoTitle = question.slice(0, 60);
  if (created) {
    const withTitle: Conversation = {
      ...created,
      title: created.title ?? autoTitle,
    };
    return [withTitle, ...conversations.filter((c) => c.id !== created.id)];
  }
  return conversations.map((conv) =>
    conv.id === conversationId && !conv.title
      ? { ...conv, title: autoTitle }
      : conv,
  );
}

export const chatReducer = createReducer(
  initialChatState,

  on(ChatActions.initChatPage, (_state, { documentId, conversationId }): ChatState => ({
    ...initialChatState,
    documentId,
    selectedConversationId: conversationId,
    loadingDocument: true,
    loadingConversations: true,
    loadingMessages: conversationId !== null,
  })),

  on(ChatActions.resetChatState, (): ChatState => initialChatState),

  on(ChatActions.clearChatError, (state): ChatState => ({
    ...state,
    error: null,
  })),

  on(ChatActions.loadDocumentSuccess, (state, { document }): ChatState => {
    if (state.documentId !== document.id) {
      return state;
    }
    const notReadyError =
      document.status !== 'ready'
        ? {
            kind: 'not_ready' as const,
            message: 'This document is still processing',
          }
        : state.error;
    return {
      ...state,
      document,
      loadingDocument: false,
      error: notReadyError,
    };
  }),

  on(ChatActions.loadDocumentFailure, (state, { documentId, error }): ChatState => {
    if (state.documentId !== documentId) {
      return state;
    }
    return {
      ...state,
      loadingDocument: false,
      loadingConversations: false,
      loadingMessages: false,
      error,
    };
  }),

  on(
    ChatActions.loadConversationsSuccess,
    (state, { documentId, conversations, routeConversationId }): ChatState => {
      if (state.documentId !== documentId) {
        return state;
      }
      const nextSelected =
        routeConversationId ?? (conversations.length > 0 ? conversations[0].id : null);
      return {
        ...state,
        conversations,
        selectedConversationId: nextSelected,
        loadingConversations: false,
        loadingMessages: nextSelected !== null,
      };
    },
  ),

  on(ChatActions.loadConversationsFailure, (state, { documentId, error }): ChatState => {
    if (state.documentId !== documentId) {
      return state;
    }
    return {
      ...state,
      loadingConversations: false,
      error: state.error ?? error,
    };
  }),

  on(ChatActions.selectConversation, (state, { documentId, conversationId }): ChatState => {
    if (state.documentId !== documentId) {
      return state;
    }
    return {
      ...state,
      selectedConversationId: conversationId,
      messages: [],
      loadingMessages: true,
      sending: false,
      lastFailedQuestion: null,
      error: null,
    };
  }),

  on(ChatActions.startNewConversation, (state): ChatState => ({
    ...state,
    selectedConversationId: null,
    messages: [],
    loadingMessages: false,
    sending: false,
    lastFailedQuestion: null,
    error: state.error?.kind === 'not_ready' ? state.error : null,
  })),

  on(ChatActions.loadMessages, (state, { conversationId }): ChatState => {
    if (state.selectedConversationId !== conversationId) {
      return state;
    }
    return {
      ...state,
      loadingMessages: true,
    };
  }),

  on(ChatActions.loadMessagesSuccess, (state, { conversationId, messages }): ChatState => {
    if (state.selectedConversationId !== conversationId) {
      return state;
    }
    return {
      ...state,
      messages,
      loadingMessages: false,
      error: state.error?.kind === 'not_ready' ? state.error : null,
    };
  }),

  on(ChatActions.loadMessagesFailure, (state, { conversationId, error }): ChatState => {
    if (state.selectedConversationId !== conversationId) {
      return state;
    }
    return {
      ...state,
      messages: [],
      loadingMessages: false,
      error,
    };
  }),

  on(ChatActions.sendQuestion, (state, { documentId, question }): ChatState => {
    if (state.documentId !== documentId) {
      return state;
    }
    const optimisticUserMsg: ChatMessage = {
      id: `optimistic-${Date.now()}`,
      conversation_id: state.selectedConversationId ?? 'pending',
      role: 'user',
      content: question,
      sources: null,
      created_at: new Date().toISOString(),
    };
    return {
      ...state,
      messages: [...state.messages, optimisticUserMsg],
      sending: true,
      lastFailedQuestion: null,
      error: null,
    };
  }),

  on(ChatActions.retryLastQuestion, (state, { documentId }): ChatState => {
    if (state.documentId !== documentId || !state.lastFailedQuestion) {
      return state;
    }
    return {
      ...state,
      sending: true,
      error: null,
    };
  }),

  on(
    ChatActions.sendQuestionSuccess,
    (
      state,
      { documentId, question, conversationId, createdConversation, assistantMessage },
    ): ChatState => {
      if (state.documentId !== documentId) {
        return state;
      }
      const updatedConversations = upsertConversation(
        state.conversations,
        createdConversation,
        conversationId,
        question,
      );
      const updatedMessages = state.messages.map((msg) =>
        msg.conversation_id === 'pending' ? { ...msg, conversation_id: conversationId } : msg,
      );
      return {
        ...state,
        conversations: updatedConversations,
        selectedConversationId: conversationId,
        messages: [...updatedMessages, assistantMessage],
        sending: false,
        lastFailedQuestion: null,
        error: null,
      };
    },
  ),

  on(
    ChatActions.sendQuestionFailure,
    (state, { documentId, conversationId, createdConversation, question, error }): ChatState => {
      if (state.documentId !== documentId) {
        return state;
      }
      const nextConversationId = createdConversation?.id ?? state.selectedConversationId ?? conversationId;
      const nextConversations = createdConversation
        ? [createdConversation, ...state.conversations.filter((c) => c.id !== createdConversation.id)]
        : state.conversations;
      const updatedMessages = nextConversationId
        ? state.messages.map((msg) =>
            msg.conversation_id === 'pending'
              ? { ...msg, conversation_id: nextConversationId }
              : msg,
          )
        : state.messages;

      return {
        ...state,
        conversations: nextConversations,
        selectedConversationId: nextConversationId,
        messages: updatedMessages,
        sending: false,
        lastFailedQuestion: error.kind === 'unavailable' ? question : null,
        error,
      };
    },
  ),

  on(ChatActions.deleteConversation, (state, { conversationId }): ChatState => ({
    ...state,
    deletingConversationId: conversationId,
  })),

  on(ChatActions.deleteConversationSuccess, (state, { conversationId }): ChatState => {
    const remaining = state.conversations.filter((c) => c.id !== conversationId);
    const wasSelected = state.selectedConversationId === conversationId;
    const nextSelected = wasSelected
      ? (remaining.length > 0 ? remaining[0].id : null)
      : state.selectedConversationId;

    return {
      ...state,
      conversations: remaining,
      selectedConversationId: nextSelected,
      messages: wasSelected ? [] : state.messages,
      loadingMessages: wasSelected && nextSelected !== null,
      deletingConversationId: null,
      lastFailedQuestion: wasSelected ? null : state.lastFailedQuestion,
      error: wasSelected ? null : state.error,
    };
  }),

  on(ChatActions.deleteConversationFailure, (state, { error }): ChatState => ({
    ...state,
    deletingConversationId: null,
    error,
  })),
);

export const chatFeature = createFeature({
  name: CHAT_FEATURE_KEY,
  reducer: chatReducer,
});
