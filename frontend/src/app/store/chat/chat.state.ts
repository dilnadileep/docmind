import { ChatErrorState, ChatMessage, Conversation } from '../../core/models/chat.model';
import { DocumentItem } from '../../core/models/document.model';

export interface ChatState {
  documentId: string | null;
  document: DocumentItem | null;
  conversations: ReadonlyArray<Conversation>;
  selectedConversationId: string | null;
  messages: ReadonlyArray<ChatMessage>;
  loadingDocument: boolean;
  loadingConversations: boolean;
  loadingMessages: boolean;
  sending: boolean;
  deletingConversationId: string | null;
  lastFailedQuestion: string | null;
  error: ChatErrorState | null;
}

export const initialChatState: ChatState = {
  documentId: null,
  document: null,
  conversations: [],
  selectedConversationId: null,
  messages: [],
  loadingDocument: false,
  loadingConversations: false,
  loadingMessages: false,
  sending: false,
  deletingConversationId: null,
  lastFailedQuestion: null,
  error: null,
};
