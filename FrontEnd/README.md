# Notes-By-Nerds: FrontEnd

Angular 22 app for Notes-By-Nerds, using standalone components, signals and Bootstrap 5.

## Commands
```bash
npm install
npm start                    # dev server on http://127.0.0.1:4200, /api goes to the backend on port 3000
npx ng build                 # production build in dist/notes-by-nerds/browser
npx ng test --watch=false    # unit tests (Vitest)
```

## Layout
```
src/app/
  app.config.ts, app.routes.ts   app setup and routes
  auth/                          route guard and the interceptor that adds the sign-in token
  shared/                        API services and models
  home, about, notes, feedbacks, control-panel, user-profile, user/   pages
```

In production the built files are served by nginx (see `Dockerfile` and `nginx.conf`), which also forwards `/api` to the backend.
