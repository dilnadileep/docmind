import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Store } from '@ngrx/store';
import { LoadingSpinnerComponent } from './shared/components/loading-spinner/loading-spinner.component';
import { AuthActions } from './store/auth/auth.actions';
import { selectIsAuthInitialized } from './store/auth/auth.selectors';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AsyncPipe, RouterOutlet, LoadingSpinnerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  private readonly store = inject(Store);

  readonly title: string = 'DocMind';
  readonly initialized$ = this.store.select(selectIsAuthInitialized);

  ngOnInit(): void {
    this.store.dispatch(AuthActions.initAuth());
  }
}
