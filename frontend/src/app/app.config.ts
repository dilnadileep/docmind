import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { TitleStrategy, provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideStore } from '@ngrx/store';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { DocMindPageTitleStrategy } from './core/services/page-title.strategy';
import { AuthEffects } from './store/auth/auth.effects';
import { AUTH_FEATURE_KEY, authReducer } from './store/auth/auth.reducer';
import { ChatEffects } from './store/chat/chat.effects';
import { CHAT_FEATURE_KEY, chatReducer } from './store/chat/chat.reducer';
import { DashboardEffects } from './store/dashboard/dashboard.effects';
import {
  DASHBOARD_FEATURE_KEY,
  dashboardReducer,
} from './store/dashboard/dashboard.reducer';
import { DocumentsEffects } from './store/documents/documents.effects';
import {
  DOCUMENTS_FEATURE_KEY,
  documentsReducer,
} from './store/documents/documents.reducer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: DocMindPageTitleStrategy },
    provideHttpClient(withInterceptors([authInterceptor, errorInterceptor])),
    provideStore({
      [AUTH_FEATURE_KEY]: authReducer,
      [DASHBOARD_FEATURE_KEY]: dashboardReducer,
      [DOCUMENTS_FEATURE_KEY]: documentsReducer,
      [CHAT_FEATURE_KEY]: chatReducer,
    }),
    provideEffects([AuthEffects, DashboardEffects, DocumentsEffects, ChatEffects]),
  ],
};
