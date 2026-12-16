import { Routes } from '@angular/router';

import { authGuard } from './auth/auth.guard';
import { HomeComponent } from './home/home.component';
import { AboutComponent } from './about/about.component';
import { FeedbacksComponent } from './feedbacks/feedbacks.component';
import { UserComponent } from './user/user.component';
import { SignUpComponent } from './user/sign-up/sign-up.component';
import { SignInComponent } from './user/sign-in/sign-in.component';
import { UserProfileComponent } from './user-profile/user-profile.component';
import { ControlPanelComponent } from './control-panel/control-panel.component';
import { NotesComponent } from './notes/notes.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Notes By Nerds' },
  { path: 'about', component: AboutComponent, title: 'About · Notes By Nerds' },
  { path: 'contact', component: FeedbacksComponent, title: 'Contact · Notes By Nerds' },
  {
    path: 'signup',
    component: UserComponent,
    title: 'Sign up · Notes By Nerds',
    children: [{ path: '', component: SignUpComponent }],
  },
  {
    path: 'login',
    component: UserComponent,
    title: 'Sign in · Notes By Nerds',
    children: [{ path: '', component: SignInComponent }],
  },
  {
    path: 'userprofile',
    component: UserProfileComponent,
    canActivate: [authGuard],
    title: 'Profile · Notes By Nerds',
  },
  {
    path: 'control-panel',
    component: ControlPanelComponent,
    canActivate: [authGuard],
    title: 'Control panel · Notes By Nerds',
  },
  { path: 'notes', component: NotesComponent, title: 'Bookshelf · Notes By Nerds' },
  { path: '**', redirectTo: '' },
];
