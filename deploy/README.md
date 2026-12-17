# Deploying Notes-By-Nerds to AWS

Everything to do with the live site is in this folder, and this page is the one guide for it. The
whole setup is made by one command, `./setup.sh`, and every script asks before anything that changes
permissions or deletes data.

```
browser ──https──▶ AWS Amplify Hosting        the Angular site (notesbynerds.nikhilamin.com)
   │
   └─────https──▶ API Gateway HTTP API ──▶ AWS Lambda (Node.js 22)   the Express API
                                              │   secrets from Parameter Store at cold start
                                              └──▶ MongoDB Atlas, free M0 cluster in AWS Sydney

GitHub Actions: CI passes on master ─▶ Deploy signs in to AWS with OIDC (no stored keys)
                                   ─▶ cdk deploy (API) ─▶ build the site with the API's address ─▶ upload to Amplify
```

Everything on AWS is made by the AWS CDK (the code is in `infra/`). The scripts here run the CDK for
you, so you don't need to learn it.

| What | Service | Cost at this size |
| --- | --- | --- |
| The website, its certificate and CDN | AWS Amplify Hosting, Basic plan | $0 on the free Basic plan |
| The API | AWS Lambda | $0 inside the 1 million requests a month free tier |
| The API's public address | API Gateway HTTP API | $0 for 1 million calls a month in the first 12 months, then about $1 per million |
| Secrets (database connection string, sign-in secret) | Systems Manager Parameter Store | $0 (standard parameters) |
| API logs, kept 2 weeks | CloudWatch Logs | a few cents at most |
| The database | MongoDB Atlas M0 | $0 (0.5 GB) |

A small site like this should cost close to nothing. `./status.sh` prints a rough figure any time.

## What you install first

The scripts are bash scripts. On Windows they don't run in Command Prompt or PowerShell, so use
**WSL** (Windows Subsystem for Linux). A Mac or Linux terminal works as it is. AWS CloudShell also
works, but its home folder holds only 1 GB, which the site's build packages nearly fill.

1. **WSL with Ubuntu** (Windows only). In PowerShell as administrator: `wsl --install -d Ubuntu`,
   restart, and finish Ubuntu's first-run setup. Open the **Ubuntu** terminal for everything below.
2. **`jq`, `zip`, `curl` and `git`:** `sudo apt update && sudo apt install -y jq zip unzip curl git`
   (on a Mac: `brew install jq`).
3. **Node.js 22**, with [nvm](https://github.com/nvm-sh/nvm#installing-and-updating):
   `nvm install 22`.
4. **The AWS CLI v2:** follow [Install the AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).
5. **The GitHub CLI (`gh`)**, so the scripts can set the deploy settings for you: follow
   [Installing gh](https://github.com/cli/cli#installation), then `gh auth login`. It's optional;
   without it the scripts print what to set by hand.

## Make the database (MongoDB Atlas)

The data lives on MongoDB Atlas's free M0 cluster, outside AWS. Do this once, in the browser.

1. Sign up for MongoDB Atlas on mongodb.com and create a project called `notes-by-nerds`.
2. **Create a cluster:** pick **M0 (Free)**, provider **AWS**, region **Sydney (ap-southeast-2)**, so
   the database sits next to the API.
3. **Database Access > Add New Database User:** a user name and a long password (use the
   **Autogenerate** button and copy it). Role: **Read and write to any database**.
4. **Network Access > Add IP Address > Allow access from anywhere** (`0.0.0.0/0`). The API runs on
   Lambda, which has no fixed IP address, so Atlas can't be narrowed to one. The long password is
   what protects it.
5. **Connect > Drivers**, and copy the connection string. It looks like
   `mongodb+srv://USER:<db_password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`.
   Put your password in place of `<db_password>`. Keep it to hand for the next step, and don't save it
   in a file in this repository.

An M0 cluster pauses after 30 days without any use. If the site stops working after a quiet month,
open Atlas and press **Resume**.

## Set it up

1. Sign in to your AWS project (the one in Asia Pacific (Sydney)). No access keys needed.

   ```bash
   aws login
   ```

2. Get the scripts (in WSL, in your Linux home folder, not under `/mnt/c`).

   ```bash
   git clone https://github.com/nikhil-amin/Notes-By-Nerds.git
   cd Notes-By-Nerds/deploy
   ```

3. See what it would do, then do it.

   ```bash
   ./setup.sh --dry-run
   ./setup.sh
   ```

   It asks for the Atlas connection string once, without showing it on screen. To skip the question,
   put it in `MONGO_URL` first: `read -rs MONGO_URL && export MONGO_URL`, paste, press Enter.

That's the whole setup. `setup.sh` makes whatever is missing, in this order, and leaves what's already
there alone, so it's safe to run again at any time:

1. **Secrets** in Parameter Store, encrypted: `MONGO_URL` (your connection string, with the database
   name `notes-by-nerds` added if it had none) and `JWT_SECRET` (a random sign-in secret it makes).
   They never appear on a command line or in the logs.
2. **The AWS CDK bootstrap** (a stack called `CDKToolkit`), once per account and Region.
3. **A role for GitHub Actions** (`NotesByNerds-GitHubDeploy`). GitHub signs in with OIDC, so no AWS
   keys are stored in GitHub, and only the `master` branch of this repository can use it.
4. **The site and the API** (`NotesByNerds-Site`, `NotesByNerds-Api`), then the first deploy: it builds
   the API into one Lambda function, builds the site with the API's address in it, and uploads it to
   Amplify. It checks that both answer.
5. **The site's address** (`notesbynerds.nikhilamin.com`) in Amplify, which makes a free certificate for it.
6. **DNS** on Cloudflare. If `CLOUDFLARE_API_TOKEN` is set, it adds the two records itself. Otherwise it
   prints them for you to add. See below.
7. **GitHub deploy settings** (`AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`, `SITE_DOMAIN` as repository
   variables), so every merge deploys.

### The DNS records on Cloudflare

Amplify needs two `CNAME` records: one that proves you own the name (for the certificate) and one that
points `notesbynerds` at the site. `setup.sh` prints both. In Cloudflare, open **nikhilamin.com > DNS >
Records > Add record**, and add each one with **Proxy status: DNS only** (the grey cloud). A proxied
(orange) record stops the certificate from being issued.

To have the script add them, make a token in Cloudflare under **My Profile > API Tokens > Create
Token > Edit zone DNS**, limited to the `nikhilamin.com` zone, and run:

```bash
read -rs CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN   # paste the token, press Enter
./setup.sh
```

The certificate usually takes a few minutes and can take longer. `./status.sh` shows how it's going.
Until then the site already works at its `amplifyapp.com` address, which `setup.sh` prints.

## How a release reaches the site

1. A pull request runs **CI**: the backend and frontend tests, and the infra and deploy script tests.
2. After CI passes on `master`, **Deploy** signs in to AWS with the GitHub role and runs
   `deploy/deploy.sh`: the API first, then the site, built with the API's address.
3. It checks that the API's `/api/health` and the site both answer.

If a release fails, the Deploy run fails and GitHub emails you. Fix it and merge again, or start the
Deploy workflow by hand from the Actions tab. Deploy skips quietly until `AWS_DEPLOY_ROLE_ARN` is set,
so merges before the first `setup.sh` don't fail.

You can also deploy from your own computer any time: `./deploy.sh` (or `./deploy.sh --site-only` for
a site-only change).

## Take it offline, and bring it back

An idle API and site cost close to nothing, so this is for when you want the site gone for a while,
not to save money.

```bash
./teardown.sh --dry-run
./teardown.sh
```

It deletes the API and the site, removes the DNS records (or lists them for you), and clears
`AWS_DEPLOY_ROLE_ARN` in GitHub so deploys skip. Your notes and accounts stay in Atlas and the secrets
stay in Parameter Store. To bring it back, run `./setup.sh` again. The site gets a new
`amplifyapp.com` address, and `setup.sh` updates or prints the new DNS records.

To remove everything instead, run `./teardown.sh --everything`. It takes the site offline first, then
asks about the secrets, the GitHub role, everyone's access and the CDK bootstrap one at a time. To
delete the secrets you type `secrets`, and to delete the bootstrap you type `CDKToolkit`; anything else
keeps them. It never touches Atlas: to delete the data, delete the cluster in Atlas. The AWS project
itself is closed in AWS Settings > Projects.

## Give someone access

**Full access, with their own console sign-in**, for someone you'd trust with everything in the
project: in AWS Settings, choose **Team > Invite new team member**, enter their email and pick the
project. To take it back, remove them on the same page. AWS only offers this in AWS Settings, so
there's no script for it.

**Limited access, from the command line**, for someone who should only look, or only switch the API
off in an emergency:

```bash
./access.sh grant ravi                 # viewer
./access.sh grant ravi operator        # change ravi to operator (same key)
./access.sh list                       # who has access, at which level
./access.sh revoke ravi                # their key stops working right away
```

| Level | Can | Can't |
| --- | --- | --- |
| viewer | See the stacks, the API's settings, metrics and logs, and the site's deploys | Change anything; read the secrets |
| operator | All of that, plus switch the API off and back on | Deploy; delete anything; read the secrets; change access; see billing |

`grant` saves their access key to a private file in your home folder. Send that file to them privately,
then delete your copy. They set it up with `aws configure --profile notes-by-nerds`, and read the logs
with `aws logs tail /notes-by-nerds/api --since 1h --profile notes-by-nerds`.

## Other commands

| Command | What it does |
| --- | --- |
| `./status.sh` | Shows what exists right now, whether the API answers, the certificate's state and a rough monthly cost. Changes nothing. |
| `./deploy.sh` | Puts the current code online. |
| `./setup.sh --new-mongo-url` | Replaces the database connection string, for example after you change the Atlas password. |
| `./setup.sh --new-jwt-secret` | Makes a new sign-in secret. Everyone has to sign in again. |
| `aws logs tail /notes-by-nerds/api --follow` | Shows the API's logs as they come in. |

Every script takes `--dry-run` (change nothing) and `--yes` (don't ask the yes/no questions; deleting
data still needs typing). `setup.sh` and `teardown.sh` take `--no-github` (don't use the GitHub CLI
even if it's signed in). `--help` lists the rest.

## In another AWS account

The names the scripts use (Region, domain, repository and so on) default to the live site's, so the
live setup needs no settings file. To set Notes-By-Nerds up somewhere else:

1. **Make an AWS project** (AWS Settings > Projects > Create project), then `aws login`. Turn on MFA for
   your sign-in in AWS Settings.
2. **Fork this repository** on GitHub, so the Deploy workflow runs for your copy, and run
   `gh auth login`.
3. **Copy `settings.example.env` to `settings.env`** in this folder (it is git-ignored) and set at
   least `DOMAIN` (or `none`), `DNS_ZONE` and `GITHUB_REPO`. The file is read as plain settings, never
   run.
4. **Run `./setup.sh --dry-run`, then `./setup.sh`**, as above.

## Notes on the Region

AWS puts new projects made from India in **Asia Pacific (Sydney)**, `ap-southeast-2`, on its free plan,
and the scripts default to it. Using Mumbai would need an account made with "Sign up for AWS
(advanced)", or AWS's advanced features turned on. Set `REGION` in `settings.env` if your project is
somewhere else.

## What's in this folder

| Path | What it is |
| --- | --- |
| `setup.sh`, `deploy.sh`, `teardown.sh`, `access.sh`, `status.sh` | The commands above |
| `lib.sh`, `settings.example.env` | Shared code and the names the scripts use |
| `aws/` | The IAM policies `access.sh` applies |
| `test/` | Tests for the scripts, with a pretend AWS, npm, npx, curl and GitHub CLI |

The AWS setup itself is in `infra/` (AWS CDK in TypeScript), and the Lambda entry point is
`BackEnd/src/lambda.js`. The GitHub workflows are in `.github/workflows/`: `ci.yml` and `deploy.yml`.

## Testing the scripts

```bash
bash deploy/test/run-tests.sh
```

This runs every script against a pretend AWS account, pretend npm and CDK, a pretend Cloudflare and a
pretend GitHub CLI, so nothing real is touched. It checks that dry runs change nothing, that a second
setup creates nothing new, that the connection string and sign-in secret never appear on a command
line, in a log or on screen, that a bad connection string is refused, that teardown keeps what it
should and only deletes what you typed, and that access changes touch only the person's own user. With
`shellcheck` installed it lints the scripts. Only you run the scripts against real AWS.

## Sources

- [Supported Regions for projects](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html) (India gets Asia Pacific (Sydney))
- [Services available on the free plan](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html)
- [AWS Lambda pricing](https://aws.amazon.com/lambda/pricing/) and [AWS Amplify pricing](https://aws.amazon.com/amplify/pricing/)
- [Invite team members to collaborate in AWS Settings](https://docs.aws.amazon.com/accounts/latest/reference/invite-team-members.html)
