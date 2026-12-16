import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { UserService } from '../../shared/user.service';

@Component({
  selector: 'app-sign-in',
  imports: [FormsModule, RouterLink],
  templateUrl: './sign-in.component.html',
  styleUrl: './sign-in.component.css',
})
export class SignInComponent implements OnInit {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  protected model = { email: '', password: '' };
  protected readonly serverErrorMessages = signal('');

  ngOnInit() {
    if (this.userService.isLoggedIn()) {
      this.router.navigateByUrl('/userprofile');
    }
  }

  onSubmit(form: NgForm) {
    if (form.invalid) return;
    this.userService.login(this.model).subscribe({
      next: (res) => {
        this.userService.setToken(res.token);
        this.router.navigateByUrl('/userprofile');
      },
      error: (err) => {
        this.serverErrorMessages.set(err.error?.message ?? 'Something went wrong. Please try again.');
      },
    });
  }
}
