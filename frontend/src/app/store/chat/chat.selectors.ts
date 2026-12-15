import { createFeatureSelector, createSelector } from '@ngrx/store';
import { CHAT_FEATURE_KEY } from './chat.reducer';
import { ChatState } from './chat.state';

export const selectChatState = createFeatureSelector<ChatState>(CHAT_FEATURE_KEY);

export const selectChatDocument = createSelector(
  selectChatState,
  (state) => state.document,
);

export const selectChatDocumentId = createSelector(
  selectChatState,
  (state) => state.documentId,
);

export const selectChatConversations = createSelector(
  selectChatState,
  (state) => state.conversations,
);

export const selectSelectedConversationId = createSelector(
  selectChatState,
  (state) => state.selectedConversationId,
);

export const selectSelectedConversation = createSelector(
  selectChatConversations,
  selectSelectedConversationId,
  (conversations, selectedId) =>
    conversations.find((conv) => conv.id === selectedId) ?? null,
);

export const selectChatMessages = createSelector(
  selectChatState,
  (state) => state.messages,
);

export const selectChatLoadingDocument = createSelector(
  selectChatState,
  (state) => state.loadingDocument,
);

export const selectChatLoadingConversations = createSelector(
  selectChatState,
  (state) => state.loadingConversations,
);

export const selectChatLoadingMessages = createSelector(
  selectChatState,
  (state) => state.loadingMessages,
);

export const selectChatSending = createSelector(
  selectChatState,
  (state) => state.sending,
);

export const selectDeletingConversationId = createSelector(
  selectChatState,
  (state) => state.deletingConversationId,
);

export const selectLastFailedQuestion = createSelector(
  selectChatState,
  (state) => state.lastFailedQuestion,
);

export const selectChatError = createSelector(
  selectChatState,
  (state) => state.error,
);
