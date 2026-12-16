import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { Feedback } from './feedback.model';

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly http = inject(HttpClient);
  private readonly baseURL = '/api/feedbacks';

  postFeedback(feedback: Feedback) {
    return this.http.post(this.baseURL, feedback);
  }
}
