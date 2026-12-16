import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { ThemeService } from './core/services/theme.service';
import { LoadingSpinnerComponent } from './shared/components/loading-spinner/loading-spinner.component';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { ToastContainerComponent } from './shared/components/toast-container/toast-container.component';
import { AuthActions } from './store/auth/auth.actions';
import {
  selectIsAuthInitialized,
  selectIsAuthenticated,
} from './store/auth/auth.selectors';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    AsyncPipe,
    RouterOutlet,
    LoadingSpinnerComponent,
    NavbarComponent,
    ToastContainerComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  private readonly store = inject(Store);
  private readonly themeService = inject(ThemeService);

  readonly title: string = 'DocMind';
  readonly initialized$ = this.store.select(selectIsAuthInitialized);
  readonly isAuthenticated$ = this.store.select(selectIsAuthenticated);

  ngOnInit(): void {
    this.themeService.initTheme();
    this.store.dispatch(AuthActions.initAuth());
  }
}
