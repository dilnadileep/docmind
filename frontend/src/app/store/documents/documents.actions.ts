import { createActionGroup, emptyProps, props } from '@ngrx/store';
import {
  DocumentItem,
  DocumentListResponse,
  DocumentPageResponse,
  DocumentQueryParams,
} from '../../core/models/document.model';

export const DocumentsActions = createActionGroup({
  source: 'Documents',
  events: {
    'Load Documents': emptyProps(),
    'Load Documents Success': props<{ response: DocumentListResponse }>(),
    'Load Documents Failure': props<{ error: string }>(),

    'Update Query': props<{ query: Partial<DocumentQueryParams> }>(),

    'Start Polling': emptyProps(),
    'Poll Documents': emptyProps(),
    'Stop Polling': emptyProps(),

    'Load Document': props<{ id: string }>(),
    'Load Document Success': props<{ document: DocumentItem }>(),
    'Load Document Failure': props<{ error: string }>(),
    'Clear Selected Document': emptyProps(),

    'Load Document Page': props<{ documentId: string; pageNumber: number }>(),
    'Load Document Page Success': props<{ page: DocumentPageResponse }>(),
    'Load Document Page Failure': props<{ error: string }>(),
    'Clear Page Preview': emptyProps(),

    'Upload Document': props<{ file: File; title?: string }>(),
    'Upload Progress': props<{ progress: number }>(),
    'Upload Document Success': props<{ document: DocumentItem }>(),
    'Upload Document Failure': props<{ error: string }>(),
    'Reset Upload State': emptyProps(),

    'Delete Document': props<{ id: string; redirectToList?: boolean }>(),
    'Delete Document Success': props<{ id: string; redirectToList?: boolean }>(),
    'Delete Document Failure': props<{ error: string }>(),

    'Clear Errors': emptyProps(),
  },
});
