import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  afterEach(() => {
    service.clear();
  });

  it('should add and auto-dismiss toasts after duration', fakeAsync(() => {
    service.error('Network error', 2000);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].variant).toBe('error');

    tick(2000);
    expect(service.toasts().length).toBe(0);
  }));

  it('should dismiss a specific toast manually', () => {
    const id1 = service.show('First', 'info', 0);
    const id2 = service.success('Second', 0);
    expect(service.toasts().length).toBe(2);

    service.dismiss(id1);
    expect(service.toasts().length).toBe(1);
    expect(service.toasts()[0].id).toBe(id2);
  });
});
