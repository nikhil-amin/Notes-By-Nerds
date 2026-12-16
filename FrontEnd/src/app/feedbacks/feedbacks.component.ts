import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';

import { FeedbackService } from '../shared/feedback.service';
import { Feedback } from '../shared/feedback.model';

@Component({
  selector: 'app-feedbacks',
  imports: [FormsModule],
  templateUrl: './feedbacks.component.html',
  styleUrl: './feedbacks.component.css',
})
export class FeedbacksComponent {
  private readonly feedbackService = inject(FeedbackService);

  protected model: Feedback = { name: '', email: '', message: '' };
  protected readonly sent = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly sending = signal(false);

  resetForm(form: NgForm) {
    form.resetForm();
    this.model = { name: '', email: '', message: '' };
    this.errorMessage.set('');
  }

  onSubmit(form: NgForm) {
    if (form.invalid) {
      this.errorMessage.set('Kindly fill in your name, a valid email and a message.');
      return;
    }
    this.sending.set(true);
    this.feedbackService.postFeedback(this.model).subscribe({
      next: () => {
        this.sending.set(false);
        this.resetForm(form);
        this.sent.set(true);
        setTimeout(() => this.sent.set(false), 4000);
      },
      error: (err) => {
        this.sending.set(false);
        this.errorMessage.set(
          Array.isArray(err.error) ? err.error.join(' ') : 'Something went wrong. Please try again.',
        );
      },
    });
  }
}
