import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeleteAccountDialogComponent } from './delete-account-dialog.component';

describe('DeleteAccountDialogComponent', () => {
  let fixture: ComponentFixture<DeleteAccountDialogComponent>;
  let component: DeleteAccountDialogComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DeleteAccountDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteAccountDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should keep confirm button disabled until DELETE is typed and password is filled', () => {
    const confirmBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;

    expect(confirmBtn.disabled).toBeTrue();

    component.form.setValue({ confirmText: 'delete', password: 'Password123!' });
    fixture.detectChanges();
    expect(component.canConfirm).toBeFalse();
    expect(confirmBtn.disabled).toBeTrue();

    component.form.setValue({ confirmText: 'DELETE', password: '' });
    fixture.detectChanges();
    expect(component.canConfirm).toBeFalse();
    expect(confirmBtn.disabled).toBeTrue();

    component.form.setValue({ confirmText: 'DELETE', password: 'Password123!' });
    fixture.detectChanges();
    expect(component.canConfirm).toBeTrue();
    expect(confirmBtn.disabled).toBeFalse();
  });

  it('should emit password on confirm when valid', () => {
    const confirmedSpy = spyOn(component.confirmed, 'emit');
    component.form.setValue({ confirmText: 'DELETE', password: 'Password123!' });
    fixture.detectChanges();

    component.onConfirm();
    expect(confirmedSpy).toHaveBeenCalledWith('Password123!');
  });
});
