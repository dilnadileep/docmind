import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideStore } from '@ngrx/store';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { AuthEffects } from './store/auth/auth.effects';
import { AUTH_FEATURE_KEY, authReducer } from './store/auth/auth.reducer';
import { ChatEffects } from './store/chat/chat.effects';
import { CHAT_FEATURE_KEY, chatReducer } from './store/chat/chat.reducer';
import { DocumentsEffects } from './store/documents/documents.effects';
import { DOCUMENTS_FEATURE_KEY, documentsReducer } from './store/documents/documents.reducer';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideStore({
      [AUTH_FEATURE_KEY]: authReducer,
      [DOCUMENTS_FEATURE_KEY]: documentsReducer,
      [CHAT_FEATURE_KEY]: chatReducer,
    }),
    provideEffects([AuthEffects, DocumentsEffects, ChatEffects]),
  ],
};
