# Notes-By-Nerds
An online platform where students sell, lend or donate their old class notes and textbooks to juniors, built with the MEAN stack.

This project uses the [MEAN stack](https://en.wikipedia.org/wiki/MEAN_(solution_stack)):
* [**M**ongoDB](https://www.mongodb.com) with [Mongoose](https://mongoosejs.com): database
* [**E**xpress](https://expressjs.com): backend framework
* [**A**ngular](https://angular.dev): frontend framework
* [**N**ode.js](https://nodejs.org): runtime environment

Originally built in 2018 as a college mini project, refreshed in 2026 to current versions (Node 22, Express 5, Mongoose 9, Angular 22, Bootstrap 5).

## What it does
* Browse the bookshelf of listed notes and search by title or author.
* Sign up and sign in to list your own notes, with a price or free to donate.
* Edit or delete only the notes you listed, from the control panel.
* Buyers contact the senior directly by email.
* Send feedback through the contact page.
* Switch between light and dark themes from the header. It follows your device setting until you pick one, then remembers your pick.

## Screenshots
The screenshots show demo listings from made-up students.

| Light | Dark |
| --- | --- |
| ![Home page, light theme](docs/screenshots/light-desktop-home.webp) | ![Home page, dark theme](docs/screenshots/dark-desktop-home.webp) |
| ![Notes page with subject filters, light theme](docs/screenshots/light-desktop-notes.webp) | ![Notes page with subject filters, dark theme](docs/screenshots/dark-desktop-notes.webp) |
| ![My notes in the control panel, light theme](docs/screenshots/light-desktop-my-notes.webp) | ![My notes in the control panel, dark theme](docs/screenshots/dark-desktop-my-notes.webp) |

On a phone:

| Notes | Menu | Add notes |
| --- | --- | --- |
| <img src="docs/screenshots/light-phone-notes.webp" alt="Notes page on a phone, light theme" width="260"> | <img src="docs/screenshots/light-phone-menu.webp" alt="Open menu on a phone, light theme" width="260"> | <img src="docs/screenshots/light-phone-add-note.webp" alt="Add notes form on a phone, light theme" width="260"> |
| <img src="docs/screenshots/dark-phone-notes.webp" alt="Notes page on a phone, dark theme" width="260"> | <img src="docs/screenshots/dark-phone-menu.webp" alt="Open menu on a phone, dark theme" width="260"> | <img src="docs/screenshots/dark-phone-add-note.webp" alt="Add notes form on a phone, dark theme" width="260"> |

## Run with Docker (easiest)
You need [Docker](https://docs.docker.com/get-docker/).

1. Copy `.env.example` to `.env` and set `JWT_SECRET` to a long random string:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. Start everything:
   ```bash
   docker compose up --build
   ```
3. Open http://localhost:8080

This starts MongoDB, the API and the Angular app behind nginx.

## Run for development
You need Node.js 22 or newer and a MongoDB (local, Docker or [Atlas](https://www.mongodb.com/atlas)). For a local one: `docker run -d -p 27017:27017 mongo:8`.

**Backend** (http://127.0.0.1:3000)
```bash
cd BackEnd
cp .env.example .env   # then set JWT_SECRET and MONGO_URL
npm install
npm run dev
```

**Frontend** (http://127.0.0.1:4200)
```bash
cd FrontEnd
npm install
npm start
```
The Angular dev server forwards `/api` calls to the backend on port 3000 (see `FrontEnd/proxy.conf.json`).

## Tests
```bash
cd BackEnd && npm test             # API tests, needs MongoDB on 127.0.0.1:27017
cd FrontEnd && npx ng test --watch=false
```
GitHub Actions runs both, plus the production build and `npm audit`, on every pull request.

## Deploy
The live site runs serverless on AWS: the Angular site on AWS Amplify Hosting, and the API on AWS Lambda behind API Gateway, with MongoDB on Atlas's free cluster. One command builds it all, and every merge to `master` deploys after CI passes. The step-by-step guide is [deploy/README.md](deploy/README.md).

## Please open an issue if
* you have any suggestion to improve this project
* you noticed any problem or error

### Author
* [Nikhil Amin](https://github.com/nikhil-amin)

### Contributors
* [Roshan Raj](https://github.com/roshan-raj)
