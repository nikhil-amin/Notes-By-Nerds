# Notes-By-Nerds: BackEnd

Node/Express REST API for Notes-By-Nerds. It stores data in MongoDB through Mongoose and signs users in with JSON Web Tokens.

## Stack
Node.js 22, Express 5, Mongoose 9, bcryptjs, jsonwebtoken, helmet, express-rate-limit.

## Environment
Copy `.env.example` to `.env` (it is git-ignored) and fill it in:

| Variable | Required | Default | What it is |
| --- | --- | --- | --- |
| `MONGO_URL` | yes | | MongoDB connection string |
| `JWT_SECRET` | yes | | Secret for signing tokens, at least 32 characters |
| `PORT` | no | `3000` | Port the API listens on |
| `JWT_EXPIRES_IN` | no | `2h` | How long a sign-in lasts |
| `CORS_ORIGINS` | no | `http://localhost:4200,http://127.0.0.1:4200` | Comma-separated frontend addresses |
| `AUTH_ATTEMPT_LIMIT` | no | `20` | Sign-in and sign-up attempts per IP per 15 minutes |

The server refuses to start if a required variable is missing.

On AWS Lambda, `MONGO_URL` and `JWT_SECRET` come from Systems Manager Parameter Store instead of `.env`: the function reads every parameter under `SSM_PARAMETER_PATH` (for example `/notes-by-nerds/`) once when it starts. A variable that is already set wins. See [deploy/README.md](../deploy/README.md).

## Commands
```bash
npm install
npm run dev     # restart on file changes
npm start       # production
npm test        # needs MongoDB; set MONGO_TEST_URL to use another one
```

## Endpoints
All routes are under `/api`. Routes marked 🔒 need an `Authorization: Bearer <token>` header.

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/api/register` | Create an account |
| POST | `/api/authenticate` | Sign in, returns `{ token }` |
| GET | `/api/userProfile` 🔒 | The signed-in user's name, email and city |
| GET | `/api/notes` | All listed notes |
| GET | `/api/notes/mine` 🔒 | Notes listed by the signed-in user |
| GET | `/api/notes/:id` | One note |
| POST | `/api/notes` 🔒 | List a note (`title`, `author`, `price`) |
| PUT | `/api/notes/:id` 🔒 | Edit your own note |
| DELETE | `/api/notes/:id` 🔒 | Delete your own note |
| POST | `/api/feedbacks` | Send feedback (`name`, `email`, `message`) |
| GET | `/api/stats` | Number of students and notes, for the home page |
| GET | `/api/health` | Health check |

Validation errors come back as `422` with a list of messages.

## Layout
```
src/
  index.js        starts the server and connects to MongoDB
  lambda.js       AWS Lambda entry point: same app, one cached MongoDB connection per warm function
  secrets.js      loads secrets from Parameter Store on Lambda
  app.js          Express app, middleware and error handling
  config.js       reads and checks environment variables
  middleware/     JWT check
  models/         Mongoose models: User, Note, Feedback
  routes/         auth, notes, feedbacks, stats
test/             API tests (node:test + supertest)
```
