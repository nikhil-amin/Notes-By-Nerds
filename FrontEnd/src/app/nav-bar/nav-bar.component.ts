import { Component, computed, effect, ElementRef, HostListener, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { ThemeService } from '../shared/theme.service';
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
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly theme = inject(ThemeService);
  protected readonly isDark = computed(() => this.theme.theme() === 'dark');

  protected readonly loggedIn = this.userService.loggedIn;
  protected readonly fullName = signal('');
  protected readonly username = computed(() => this.fullName().split(' ')[0]);
  protected readonly initials = computed(() =>
    this.fullName()
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join(''),
  );
  protected readonly navbarOpen = signal(false);
  protected readonly menuOpen = signal(false);

  constructor() {
    // Load the user's name whenever they sign in, including after a page refresh.
    effect(() => {
      if (this.loggedIn()) {
        this.userService.getUserProfile().subscribe({
          next: (res) => this.fullName.set(res.user.fullName),
          error: () => this.fullName.set(''),
        });
      } else {
        this.fullName.set('');
      }
    });
  }

  @HostListener('document:keydown.escape')
  closeMenus() {
    this.navbarOpen.set(false);
    this.menuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.menuOpen() && !this.host.nativeElement.contains(event.target as Node)) {
      this.closeMenus();
    }
  }

  toggleNavbar() {
    this.navbarOpen.update((open) => !open);
    // On a phone the account links sit inside the open menu.
    this.menuOpen.set(this.navbarOpen());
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
