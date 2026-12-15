import { Routes } from '@angular/router';

export const DOCUMENTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./documents-list/documents-list.component').then(
        (m) => m.DocumentsListComponent,
      ),
    title: 'Documents — DocMind',
  },
  {
    path: ':documentId/chat/:conversationId',
    loadComponent: () =>
      import('../chat/chat-page/chat-page.component').then(
        (m) => m.ChatPageComponent,
      ),
    title: 'Chat — DocMind',
  },
  {
    path: ':documentId/chat',
    loadComponent: () =>
      import('../chat/chat-page/chat-page.component').then(
        (m) => m.ChatPageComponent,
      ),
    title: 'Chat — DocMind',
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./document-details/document-details.component').then(
        (m) => m.DocumentDetailsComponent,
      ),
    title: 'Document Details — DocMind',
  },
];
