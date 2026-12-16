import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { UserService } from '../shared/user.service';

export const authGuard: CanActivateFn = () => {
  const userService = inject(UserService);
  if (userService.isLoggedIn()) {
    return true;
  }
  userService.deleteToken();
  return inject(Router).parseUrl('/login');
};
