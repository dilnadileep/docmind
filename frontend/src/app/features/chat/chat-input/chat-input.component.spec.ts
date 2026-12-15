import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatInputComponent, MAX_QUESTION_LENGTH } from './chat-input.component';

describe('ChatInputComponent', () => {
  let fixture: ComponentFixture<ChatInputComponent>;
  let component: ChatInputComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatInputComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should disable send button for empty, whitespace-only, or over-limit text', () => {
    const sendBtn = (fixture.nativeElement as HTMLElement).querySelector(
      '.send-btn',
    ) as HTMLButtonElement;

    expect(sendBtn.disabled).toBeTrue();

    component.value = '   \n\t  ';
    fixture.detectChanges();
    expect(component.canSend).toBeFalse();
    expect(sendBtn.disabled).toBeTrue();

    component.value = 'a'.repeat(MAX_QUESTION_LENGTH + 1);
    fixture.detectChanges();
    expect(component.isOverLimit).toBeTrue();
    expect(component.canSend).toBeFalse();
    expect(sendBtn.disabled).toBeTrue();
  });

  it('should send trimmed question on Enter and insert newline on Shift+Enter', () => {
    const submittedSpy = spyOn(component.submitted, 'emit');
    const textarea = (fixture.nativeElement as HTMLElement).querySelector(
      'textarea',
    ) as HTMLTextAreaElement;

    component.value = '  What is the main point?  ';
    fixture.detectChanges();

    const shiftEnter = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true });
    textarea.dispatchEvent(shiftEnter);
    expect(submittedSpy).not.toHaveBeenCalled();

    const enter = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: false });
    const preventSpy = spyOn(enter, 'preventDefault');
    component.onKeydown(enter);

    expect(preventSpy).toHaveBeenCalled();
    expect(submittedSpy).toHaveBeenCalledWith('What is the main point?');
    expect(component.value).toBe('');
  });
});
