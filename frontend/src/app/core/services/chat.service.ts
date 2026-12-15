import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import {
  AskQuestionRequest,
  ChatMessage,
  Conversation,
  CreateConversationRequest,
} from '../models/chat.model';

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = API_CONFIG.baseUrl;

  listConversations(documentId: string): Observable<ReadonlyArray<Conversation>> {
    return this.http.get<ReadonlyArray<Conversation>>(
      `${this.baseUrl}/documents/${documentId}/conversations`,
    );
  }

  createConversation(
    documentId: string,
    payload?: CreateConversationRequest,
  ): Observable<Conversation> {
    return this.http.post<Conversation>(
      `${this.baseUrl}/documents/${documentId}/conversations`,
      payload ?? {},
    );
  }

  getMessages(conversationId: string): Observable<ReadonlyArray<ChatMessage>> {
    return this.http.get<ReadonlyArray<ChatMessage>>(
      `${this.baseUrl}/conversations/${conversationId}/messages`,
    );
  }

  sendQuestion(
    conversationId: string,
    payload: AskQuestionRequest,
  ): Observable<ChatMessage> {
    return this.http.post<ChatMessage>(
      `${this.baseUrl}/conversations/${conversationId}/messages`,
      payload,
    );
  }

  deleteConversation(conversationId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/conversations/${conversationId}`);
  }
}
