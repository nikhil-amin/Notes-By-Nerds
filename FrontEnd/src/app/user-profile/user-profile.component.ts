import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { UserService } from '../shared/user.service';
import { UserProfile } from '../shared/user.model';

@Component({
  selector: 'app-user-profile',
  imports: [RouterLink],
  templateUrl: './user-profile.component.html',
  styleUrl: './user-profile.component.css',
})
export class UserProfileComponent implements OnInit {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  protected readonly userDetails = signal<UserProfile | null>(null);
  protected readonly greetings = signal(false);
  protected readonly activeTab = signal<'details' | 'about'>('details');

  ngOnInit() {
    this.userService.getUserProfile().subscribe({
      next: (res) => {
        this.userDetails.set(res.user);
        this.greetings.set(true);
        setTimeout(() => this.greetings.set(false), 3000);
      },
    });
  }

  firstName(user: UserProfile) {
    return user.fullName.split(' ')[0];
  }

  initials(user: UserProfile) {
    return user.fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  lastName(user: UserProfile) {
    return user.fullName.split(' ').slice(1).join(' ');
  }

  onLogout() {
    this.userService.deleteToken();
    this.router.navigate(['/login']);
  }
}
