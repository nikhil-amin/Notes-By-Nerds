import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { UserService } from '../shared/user.service';

@Component({
  selector: 'app-nav-bar',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav-bar.component.html',
  styleUrl: './nav-bar.component.css',
})
export class NavBarComponent {
  private readonly userService = inject(UserService);
  private readonly router = inject(Router);

  protected readonly loggedIn = this.userService.loggedIn;
  protected readonly username = signal('');
  protected readonly navbarOpen = signal(false);
  protected readonly menuOpen = signal(false);

  constructor() {
    // Load the user's name whenever they sign in, including after a page refresh.
    effect(() => {
      if (this.loggedIn()) {
        this.userService.getUserProfile().subscribe({
          next: (res) => this.username.set(res.user.fullName.toUpperCase()),
          error: () => this.username.set(''),
        });
      } else {
        this.username.set('');
      }
    });
  }

  toggleNavbar() {
    this.navbarOpen.update((open) => !open);
  }

  closeMenus() {
    this.navbarOpen.set(false);
    this.menuOpen.set(false);
  }

  toggleMenu() {
    this.menuOpen.update((open) => !open);
  }

  onLogout() {
    this.userService.deleteToken();
    this.closeMenus();
    this.router.navigate(['/login']);
  }
}
