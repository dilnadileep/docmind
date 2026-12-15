export type MessageRole = 'user' | 'assistant';

export interface MessageSource {
  chunk_id: string;
  page_number: number;
  snippet: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  sources: ReadonlyArray<MessageSource> | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  document_id: string;
  title: string | null;
  created_at: string;
}

export interface CreateConversationRequest {
  title?: string | null;
}

export interface AskQuestionRequest {
  question: string;
}

export type ChatErrorKind =
  | 'unavailable'
  | 'rate_limit'
  | 'not_ready'
  | 'not_found'
  | 'general';

export interface ChatErrorState {
  kind: ChatErrorKind;
  message: string;
}
