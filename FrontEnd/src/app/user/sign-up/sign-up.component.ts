import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { UserService } from '../../shared/user.service';
import { User } from '../../shared/user.model';

@Component({
  selector: 'app-sign-up',
  imports: [FormsModule, RouterLink],
  templateUrl: './sign-up.component.html',
  styleUrl: './sign-up.component.css',
})
export class SignUpComponent {
  private readonly userService = inject(UserService);

  protected model: User = { fullName: '', city: '', email: '', password: '' };
  protected readonly showSuccessMessage = signal(false);
  protected readonly serverErrorMessages = signal<string[]>([]);

  onSubmit(form: NgForm) {
    if (form.invalid) return;
    this.userService.postUser(this.model).subscribe({
      next: () => {
        this.showSuccessMessage.set(true);
        this.resetForm(form);
      },
      error: (err) => {
        this.serverErrorMessages.set(
          Array.isArray(err.error) ? err.error : ['Something went wrong. Please try again.'],
        );
      },
    });
  }

  resetForm(form: NgForm) {
    this.model = { fullName: '', city: '', email: '', password: '' };
    form.resetForm();
    this.serverErrorMessages.set([]);
  }
}
