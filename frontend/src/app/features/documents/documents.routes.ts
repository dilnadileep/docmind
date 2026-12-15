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
    path: ':id',
    loadComponent: () =>
      import('./document-details/document-details.component').then(
        (m) => m.DocumentDetailsComponent,
      ),
    title: 'Document Details — DocMind',
  },
];
