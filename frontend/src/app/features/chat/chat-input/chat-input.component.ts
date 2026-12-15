import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

export const MAX_QUESTION_LENGTH = 1000;
export const NEAR_LIMIT_THRESHOLD = 900;

@Component({
  selector: 'app-chat-input',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat-input.component.html',
  styleUrl: './chat-input.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatInputComponent {
  readonly sending = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  readonly submitted = output<string>();

  readonly textareaRef = viewChild<ElementRef<HTMLTextAreaElement>>('questionInput');

  readonly maxLength = MAX_QUESTION_LENGTH;
  value = '';
  private wasSending = false;

  constructor() {
    effect(() => {
      const currentlySending = this.sending();
      if (this.wasSending && !currentlySending) {
        this.focusInput();
      }
      this.wasSending = currentlySending;
    });
  }

  get trimmedLength(): number {
    return this.value.trim().length;
  }

  get isOverLimit(): boolean {
    return this.value.length > MAX_QUESTION_LENGTH;
  }

  get isNearLimit(): boolean {
    return this.value.length >= NEAR_LIMIT_THRESHOLD;
  }

  get canSend(): boolean {
    return (
      this.trimmedLength > 0 &&
      !this.isOverLimit &&
      !this.sending() &&
      !this.disabled()
    );
  }

  onInput(): void {
    this.adjustTextareaHeight();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.onSend();
    }
  }

  onSend(): void {
    if (!this.canSend) {
      return;
    }
    const question = this.value.trim();
    this.value = '';
    this.resetTextareaHeight();
    this.submitted.emit(question);
    this.focusInput();
  }

  focusInput(): void {
    const el = this.textareaRef()?.nativeElement;
    if (el) {
      el.focus();
    }
  }

  private adjustTextareaHeight(): void {
    const el = this.textareaRef()?.nativeElement;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }

  private resetTextareaHeight(): void {
    const el = this.textareaRef()?.nativeElement;
    if (el) {
      el.style.height = 'auto';
    }
  }
}
