import {
  HttpClient,
  HttpEvent,
  HttpEventType,
  HttpParams,
  HttpResponse,
  HttpUploadProgressEvent,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, filter, map } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import {
  DocumentItem,
  DocumentListResponse,
  DocumentPageResponse,
  DocumentQueryParams,
  UploadProgressEvent,
} from '../models/document.model';

@Injectable({
  providedIn: 'root',
})
export class DocumentsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${API_CONFIG.baseUrl}/documents`;

  listDocuments(query: DocumentQueryParams): Observable<DocumentListResponse> {
    let params = new HttpParams()
      .set('page', String(query.page))
      .set('page_size', String(query.pageSize))
      .set('sort_by', query.sortBy)
      .set('sort_order', query.sortOrder);

    const trimmedSearch = query.search.trim();
    if (trimmedSearch.length > 0) {
      params = params.set('search', trimmedSearch);
    }

    return this.http.get<DocumentListResponse>(this.baseUrl, { params });
  }

  getDocument(id: string): Observable<DocumentItem> {
    return this.http.get<DocumentItem>(`${this.baseUrl}/${id}`);
  }

  getDocumentPage(documentId: string, pageNumber: number): Observable<DocumentPageResponse> {
    return this.http.get<DocumentPageResponse>(`${this.baseUrl}/${documentId}/pages/${pageNumber}`);
  }

  uploadDocument(file: File, title?: string): Observable<UploadProgressEvent> {
    const formData = new FormData();
    formData.append('file', file);
    const trimmedTitle = title?.trim();
    if (trimmedTitle) {
      formData.append('title', trimmedTitle);
    }

    return this.http
      .post<DocumentItem>(this.baseUrl, formData, {
        reportProgress: true,
        observe: 'events',
      })
      .pipe(
        filter(
          (
            event: HttpEvent<DocumentItem>,
          ): event is HttpUploadProgressEvent | HttpResponse<DocumentItem> =>
            event.type === HttpEventType.UploadProgress ||
            event instanceof HttpResponse,
        ),
        map((event): UploadProgressEvent => {
          if (event instanceof HttpResponse) {
            return {
              type: 'complete',
              document: event.body as DocumentItem,
            };
          }
          const total = event.total ?? file.size;
          const progress = total > 0 ? Math.min(100, Math.round((event.loaded / total) * 100)) : 0;
          return { type: 'progress', progress };
        }),
      );
  }

  deleteDocument(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
