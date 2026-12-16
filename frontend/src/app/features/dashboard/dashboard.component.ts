import { AsyncPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { AlertBannerComponent } from '../../shared/components/alert-banner/alert-banner.component';
import { selectAuthUser } from '../../store/auth/auth.selectors';
import { DashboardActions } from '../../store/dashboard/dashboard.actions';
import {
  selectDashboardError,
  selectDashboardLoading,
  selectDashboardSummary,
} from '../../store/dashboard/dashboard.selectors';
import { UploadDialogComponent } from '../documents/upload-dialog/upload-dialog.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    RouterLink,
    AlertBannerComponent,
    UploadDialogComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit {
  private readonly store = inject(Store);

  readonly user$ = this.store.select(selectAuthUser);
  readonly summary$ = this.store.select(selectDashboardSummary);
  readonly loading$ = this.store.select(selectDashboardLoading);
  readonly error$ = this.store.select(selectDashboardError);

  showUploadDialog = false;

  ngOnInit(): void {
    this.store.dispatch(DashboardActions.loadSummary());
  }

  retryLoad(): void {
    this.store.dispatch(DashboardActions.loadSummary());
  }

  openUploadDialog(): void {
    this.showUploadDialog = true;
  }

  closeUploadDialog(): void {
    this.showUploadDialog = false;
  }
}
