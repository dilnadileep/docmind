import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { ChatErrorState, ChatMessage, Conversation } from '../../core/models/chat.model';
import { DocumentItem } from '../../core/models/document.model';

export const ChatActions = createActionGroup({
  source: 'Chat',
  events: {
    'Init Chat Page': props<{ documentId: string; conversationId: string | null }>(),
    'Reset Chat State': emptyProps(),
    'Clear Chat Error': emptyProps(),

    'Load Document Success': props<{ document: DocumentItem }>(),
    'Load Document Failure': props<{ documentId: string; error: ChatErrorState }>(),

    'Load Conversations Success': props<{
      documentId: string;
      conversations: ReadonlyArray<Conversation>;
      routeConversationId: string | null;
    }>(),
    'Load Conversations Failure': props<{ documentId: string; error: ChatErrorState }>(),

    'Select Conversation': props<{ documentId: string; conversationId: string }>(),
    'Start New Conversation': emptyProps(),

    'Load Messages': props<{ conversationId: string }>(),
    'Load Messages Success': props<{
      conversationId: string;
      messages: ReadonlyArray<ChatMessage>;
    }>(),
    'Load Messages Failure': props<{ conversationId: string; error: ChatErrorState }>(),

    'Send Question': props<{ documentId: string; question: string }>(),
    'Retry Last Question': props<{ documentId: string }>(),
    'Send Question Success': props<{
      documentId: string;
      question: string;
      conversationId: string;
      createdConversation: Conversation | null;
      assistantMessage: ChatMessage;
    }>(),
    'Send Question Failure': props<{
      documentId: string;
      conversationId: string | null;
      createdConversation: Conversation | null;
      question: string;
      error: ChatErrorState;
    }>(),

    'Delete Conversation': props<{ conversationId: string }>(),
    'Delete Conversation Success': props<{ conversationId: string }>(),
    'Delete Conversation Failure': props<{ error: ChatErrorState }>(),
  },
});
