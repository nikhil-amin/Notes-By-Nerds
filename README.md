# Notes-By-Nerds

[![CI](https://github.com/nikhil-amin/Notes-By-Nerds/actions/workflows/ci.yml/badge.svg)](https://github.com/nikhil-amin/Notes-By-Nerds/actions/workflows/ci.yml)
[![Deploy](https://github.com/nikhil-amin/Notes-By-Nerds/actions/workflows/deploy.yml/badge.svg)](https://github.com/nikhil-amin/Notes-By-Nerds/actions/workflows/deploy.yml)

A marketplace where students sell, lend or donate their old class notes and textbooks to juniors. Seniors list what they no longer need, and juniors browse the bookshelf and get in touch by email.

**Live site: [notesbynerds.nikhilamin.com](https://notesbynerds.nikhilamin.com)**

Built in 2018 as a college mini project on the MEAN stack, and rebuilt in 2026 on current versions with a new design, dark mode, tests, CI and a serverless deployment on AWS.

![Home page, light theme](docs/screenshots/light-desktop-home.webp)

## Features
* **Bookshelf:** browse every listed note, search by title or author, filter by subject, or show only free notes.
* **Listings:** sign up, then list your notes with a price in rupees, or as free to donate.
* **Control panel:** edit or delete the notes you listed. Only the owner can change a listing.
* **Contact:** buyers reach the senior directly by email, and anyone can send feedback from the contact page.
* **Light and dark themes:** follows your device setting until you pick one, then remembers your pick.
* **Works on phones:** responsive layout with a collapsible menu.

## Tech stack
| Layer | Technology |
| --- | --- |
| Frontend | Angular 22 (standalone components, signals), TypeScript, Bootstrap 5 |
| Backend | Node.js 22, Express 5, JSON Web Token sign-in, bcrypt password hashing |
| Database | MongoDB with Mongoose 9 (MongoDB Atlas in production) |
| Hosting | AWS Amplify Hosting (site), AWS Lambda and API Gateway (API), Systems Manager Parameter Store (secrets) |
| Infrastructure as code | AWS CDK in TypeScript |
| CI/CD | GitHub Actions, deploying to AWS with OIDC (no stored AWS keys) |
| Local setup | Docker Compose (MongoDB, API, and the Angular app behind nginx) |

## Architecture
```
browser ──https──▶ AWS Amplify Hosting           Angular site
   │
   └─────https──▶ API Gateway HTTP API ──▶ AWS Lambda (Node.js 22)   Express API
                                              │   secrets from Parameter Store at cold start
                                              └──▶ MongoDB Atlas
```
The same Express app runs as a normal server locally and on Lambda through `serverless-http`, so there is one codebase for both.

## Security
* Passwords are hashed with bcrypt, and sign-ins use short-lived JSON Web Tokens.
* Only a note's owner can edit or delete it.
* Sign-in, sign-up and feedback are rate limited.
* Request data can't be read as MongoDB query operators.
* `helmet` sets secure HTTP headers, and secrets live in environment variables or Parameter Store, kept out of the code.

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

## Project structure
```
BackEnd/    Express REST API (routes, Mongoose models, tests)
FrontEnd/   Angular app
infra/      AWS CDK stacks for the API, the site and GitHub deploys
deploy/     setup, deploy, status and teardown scripts, and the deployment guide
docs/       README screenshots
```
The [BackEnd README](BackEnd/README.md) lists every API endpoint and setting, and the [FrontEnd README](FrontEnd/README.md) explains the app's layout.

## Getting started
### Run with Docker (easiest)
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

### Run for development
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

## Deployment
One command, `./setup.sh` in the `deploy` folder, builds the whole AWS setup with the CDK. After that, every merge to `master` deploys automatically once CI passes: GitHub Actions signs in to AWS with OIDC, deploys the API, builds the site with the API's address and uploads it to Amplify. At this size it costs close to nothing to run. The step-by-step guide is [deploy/README.md](deploy/README.md).

## Contributing
Suggestions and bug reports are welcome. Please [open an issue](https://github.com/nikhil-amin/Notes-By-Nerds/issues), or send a pull request against `master`.

## Author
**Nikhil Amin**, Java Full Stack Developer: [nikhilamin.com](https://nikhilamin.com) · [GitHub](https://github.com/nikhil-amin) · [LinkedIn](https://www.linkedin.com/in/nikhilamin073)

### Contributors
* [Roshan Raj](https://github.com/roshan-raj)
