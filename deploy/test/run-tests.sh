#!/usr/bin/env bash
# Tests the deploy scripts against a pretend AWS account, AWS CDK, GitHub CLI and Cloudflare
# (test/fake-*). Nothing reaches AWS, GitHub or Cloudflare.
#   bash deploy/test/run-tests.sh
# Needs bash, jq, python3, Node.js and zip; runs shellcheck too if it's installed.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS="$(cd "$HERE/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# The scripts work on a scratch copy of the repository's layout, so the real one isn't touched.
export DEPLOY_REPO_ROOT="$WORK/repo"
for dir in BackEnd FrontEnd infra; do
  mkdir -p "$DEPLOY_REPO_ROOT/$dir"
  echo '{}' > "$DEPLOY_REPO_ROOT/$dir/package-lock.json"
done

export AWS_BIN="$HERE/fake-aws" FAKE_AWS_STATE="$WORK/state.json" FAKE_AWS_LOG="$WORK/calls.log"
export GH_BIN="$HERE/fake-gh" FAKE_GH_LOG="$WORK/gh.log"
export NPX_BIN="$HERE/fake-npx" FAKE_NPX_LOG="$WORK/npx.log"
export NPM_BIN="$HERE/fake-npm" FAKE_NPM_LOG="$WORK/npm.log"
export CURL_BIN="$HERE/fake-curl" FAKE_CURL_LOG="$WORK/curl.log" FAKE_CF_STATE="$WORK/cloudflare.json"
export KEY_DIR="$WORK/keys" CLOUDFLARE_API_TOKEN="" WAIT_SECONDS=0 AWS_SETTINGS="$WORK/none.env"
unset MONGO_URL EXPECTED_ACCOUNT DOMAIN REGION
: > "$AWS_SETTINGS"
touch "$FAKE_AWS_LOG" "$FAKE_GH_LOG" "$FAKE_NPX_LOG" "$FAKE_NPM_LOG" "$FAKE_CURL_LOG"
mkdir -p "$KEY_DIR"
chmod +x "$HERE"/fake-*

# A pretend Atlas connection string, made at run time so secret scanners don't take it for a real one.
SRV='mongodb+srv' DB_PW="pw$RANDOM$RANDOM$RANDOM"
MONGO="$SRV://nbn:$DB_PW@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority"
SITE=NotesByNerds-Site API=NotesByNerds-Api GH_STACK=NotesByNerds-GitHubDeploy

passed=0
pass() { passed=$((passed + 1)); printf '  ok  %s\n' "$*"; }
fail() { printf '  FAIL %s\n' "$*" >&2; exit 1; }
state() { jq -r "$1" "$FAKE_AWS_STATE"; }
lines() { wc -l < "$1" | tr -d ' '; }
since() { tail -n +"$(($2 + 1))" "$1"; }
writes_since() { since "$FAKE_AWS_LOG" "$1" \
  | grep -cE '"(create|put|attach|delete|detach|start|update|add|remove|tag)-' || true; }
cdk_since() { since "$FAKE_NPX_LOG" "$1" | jq -r 'select(.args[0] == "cdk") | .args[1:] | join(" ")'; }
run() { "$@" > "$WORK/out.txt" 2>&1 </dev/null || { cat "$WORK/out.txt" >&2; fail "$* exited with an error"; }; }
run_fails() { if "$@" > "$WORK/out.txt" 2>&1 </dev/null; then cat "$WORK/out.txt" >&2; fail "$* should have stopped"; fi; }
said() { grep -q -- "$1" "$WORK/out.txt" || { cat "$WORK/out.txt" >&2; fail "expected output: $1"; }; }

echo "shellcheck"
if command -v shellcheck >/dev/null; then
  (cd "$SCRIPTS" && shellcheck -x -s bash --severity=warning ./*.sh test/run-tests.sh) \
    || fail "shellcheck found problems"
  pass "no warnings"
else
  echo "  (skipped, shellcheck isn't installed)"
fi

echo "setup.sh on an empty account"
run "$SCRIPTS/setup.sh" --dry-run
[[ "$(writes_since 0)" == 0 ]] || fail "dry run sent a write call"
[[ ! -s "$FAKE_GH_LOG" ]] || fail "dry run called GitHub"
! cdk_since 0 | grep -qE '^(deploy|bootstrap)' || fail "dry run ran cdk deploy or bootstrap"
! grep -q uploaded "$FAKE_CURL_LOG" || fail "dry run uploaded the site"
said "would ask for your MongoDB Atlas connection string"
said "\[dry run\] cdk bootstrap aws://123456789012/ap-southeast-2"
said "\[dry run\] cdk deploy $SITE $API"
pass "--dry-run changes nothing and shows what it would make"

run_fails "$SCRIPTS/setup.sh" --yes
said "MONGO_URL isn't set and there's no terminal"
[[ "$(state '.params | length')" == 0 ]] || fail "saved a secret without a connection string"
PLACEHOLDER="<db_""password>"
MONGO_URL="$SRV://nbn:$PLACEHOLDER@cluster0.abcde.mongodb.net/" run_fails "$SCRIPTS/setup.sh" --yes
said "placeholder"
MONGO_URL='postgres://nope' run_fails "$SCRIPTS/setup.sh" --yes
said "doesn't look like a MongoDB connection string"
[[ "$(state '.params | length')" == 0 ]] || fail "saved a bad connection string"
pass "stops on a missing, placeholder or wrong connection string, saving nothing"

before_npx="$(lines "$FAKE_NPX_LOG")"
MONGO_URL="$MONGO" run "$SCRIPTS/setup.sh" --yes
[[ "$(state '.params["/notes-by-nerds/MONGO_URL"].type')" == SecureString ]] || fail "MONGO_URL isn't a SecureString"
[[ "$(state '.params["/notes-by-nerds/MONGO_URL"].value')" == \
  "$SRV://nbn:$DB_PW@cluster0.abcde.mongodb.net/notes-by-nerds?retryWrites=true&w=majority" ]] \
  || fail "MONGO_URL wasn't saved with the database name added: $(state '.params["/notes-by-nerds/MONGO_URL"].value')"
[[ "$(state '.params["/notes-by-nerds/JWT_SECRET"].value')" =~ ^[0-9a-f]{64}$ ]] || fail "JWT_SECRET isn't 64 random hex characters"
jwt="$(state '.params["/notes-by-nerds/JWT_SECRET"].value')"
for log in "$FAKE_AWS_LOG" "$FAKE_NPX_LOG" "$FAKE_CURL_LOG" "$FAKE_GH_LOG" "$WORK/out.txt"; do
  ! grep -qF -e "$DB_PW" -e "$jwt" "$log" || fail "a secret showed up in $(basename "$log")"
done
pass "saves both secrets encrypted, adds the database name, and no secret is on a command line or in the output"
[[ "$(cdk_since "$before_npx")" == "$(printf '%s\n' \
  'bootstrap aws://123456789012/ap-southeast-2 --tags app=notes-by-nerds' \
  "deploy $GH_STACK --exclusively --require-approval never --progress events" \
  "deploy $SITE $API --exclusively --require-approval never --progress events")" ]] \
  || fail "unexpected cdk calls: $(cdk_since "$before_npx")"
since "$FAKE_NPX_LOG" "$before_npx" | jq -e 'select(.args[0] == "cdk" and .args[1] == "deploy")
  | select(.env.SITE_DOMAIN == "notesbynerds.nikhilamin.com" and .env.GITHUB_OIDC_PROVIDER_EXISTS == "false"
           and .env.AWS_ACCESS_KEY_ID == "ASIAFAKE" and .env.AWS_SESSION_TOKEN == "fake-session-token"
           and .env.CDK_DEFAULT_ACCOUNT == "123456789012" and .env.SSM_PARAMETER_PATH == "/notes-by-nerds/")' >/dev/null \
  || fail "the CDK didn't get the settings and the AWS CLI's credentials"
pass "bootstraps the CDK, then deploys the GitHub role, the site and the API with the settings"
jq -e 'select(.args[:2] == ["ng", "build"] and .args[3] == "NBN_API_URL='\''https://abc123.execute-api.ap-southeast-2.amazonaws.com'\''")' \
  "$FAKE_NPX_LOG" >/dev/null || fail "the site wasn't built with the API's address"
grep -q '"uploaded"' "$FAKE_CURL_LOG" || fail "the site wasn't uploaded"
! grep -q 'X-Amz-Signature' <(jq -c 'select(type == "array")' "$FAKE_CURL_LOG") || fail "the signed upload address was on curl's command line"
app_id="$(state '.stacks["NotesByNerds-Site"].outputs.AppId')"
[[ "$(state ".apps[\"$app_id\"].jobs[-1].status")" == SUCCEED ]] || fail "the Amplify deploy didn't finish"
grep -q 'abc123.execute-api.ap-southeast-2.amazonaws.com/api/health' "$FAKE_CURL_LOG" || fail "didn't check the API answers"
pass "builds the site with the API's address, uploads it to Amplify and checks both answer"
[[ "$(state ".apps[\"$app_id\"].domains[\"nikhilamin.com\"].subDomains[0].subDomainSetting.prefix")" == notesbynerds ]] \
  || fail "no notesbynerds.nikhilamin.com on Amplify"
said "_abc123.notesbynerds.nikhilamin.com  ->  _xyz789.acm-validations.aws"
said "notesbynerds.nikhilamin.com  ->  d111abc.cloudfront.net"
pass "adds notesbynerds.nikhilamin.com to Amplify and prints its two DNS records without a Cloudflare token"
for var in "AWS_DEPLOY_ROLE_ARN arn:aws:iam::123456789012:role/notes-by-nerds-github-deploy" \
           "AWS_REGION ap-southeast-2" "SITE_DOMAIN notesbynerds.nikhilamin.com"; do
  jq -e --arg n "${var%% *}" --arg v "${var#* }" 'select(.args[:3] == ["variable", "set", $n] and .args[4] == $v)' \
    "$FAKE_GH_LOG" >/dev/null || fail "GitHub variable ${var%% *} not set"
done
! jq -e 'select(.args[0] == "secret")' "$FAKE_GH_LOG" >/dev/null || fail "set a GitHub secret"
pass "sets the three GitHub variables, and no GitHub secrets"

echo "setup.sh again"
before="$(lines "$FAKE_AWS_LOG")"; before_npx="$(lines "$FAKE_NPX_LOG")"
run "$SCRIPTS/setup.sh" --yes
! since "$FAKE_AWS_LOG" "$before" | grep -qE '"(put-parameter|create-domain-association)"' || fail "made a secret or domain again"
! cdk_since "$before_npx" | grep -q '^bootstrap' || fail "bootstrapped again"
said "MONGO_URL is set" ; said "Already added"
pass "keeps the secrets, the bootstrap and the domain; only deploys the code again"

export CLOUDFLARE_API_TOKEN="cf-test-token-123"
run "$SCRIPTS/setup.sh" --yes
[[ "$(jq -r '[.[] | select(.type == "CNAME" and .proxied == false) | .name] | sort | join(",")' "$WORK/cloudflare.json")" \
  == "_abc123.notesbynerds.nikhilamin.com,notesbynerds.nikhilamin.com" ]] || fail "the CNAME records aren't in Cloudflare as DNS only"
! grep -q cf-test-token-123 "$FAKE_CURL_LOG" || fail "the Cloudflare token was on curl's command line"
run "$SCRIPTS/setup.sh" --yes
said "notesbynerds.nikhilamin.com already points at d111abc.cloudfront.net"
[[ "$(jq length "$WORK/cloudflare.json")" == 2 ]] || fail "made duplicate DNS records"
pass "with a Cloudflare token, adds both records as DNS only, once, without the token on a command line"

old_jwt="$jwt"
run "$SCRIPTS/setup.sh" --yes --new-jwt-secret
[[ "$(state '.params["/notes-by-nerds/JWT_SECRET"].value')" != "$old_jwt" ]] || fail "JWT_SECRET didn't change"
[[ "$(state '.functions["NotesByNerds-Api-ApiFunction-FAKE"].description')" == *"secrets changed"* ]] \
  || fail "the API wasn't restarted with the new secret"
pass "--new-jwt-secret replaces it and makes the API start fresh"

echo "deploy.sh"
before_npx="$(lines "$FAKE_NPX_LOG")"
run "$SCRIPTS/deploy.sh" --site-only --yes --skip-install
[[ "$(cdk_since "$before_npx")" == "deploy $SITE --exclusively --require-approval never --progress events" ]] \
  || fail "--site-only deployed the API: $(cdk_since "$before_npx")"
pass "--site-only leaves the API alone"
FAKE_AMPLIFY_RESULT=FAILED run_fails "$SCRIPTS/deploy.sh" --yes --skip-install
said "Amplify didn't publish the site"
FAKE_CURL_DOWN=1 run_fails "$SCRIPTS/deploy.sh" --yes --skip-install
said "doesn't answer"
pass "fails when Amplify doesn't publish or the API doesn't answer"
before="$(lines "$FAKE_AWS_LOG")"
run "$SCRIPTS/deploy.sh" --dry-run --skip-install
[[ "$(writes_since "$before")" == 0 ]] || fail "deploy --dry-run sent a write call"
pass "deploy --dry-run changes nothing"
# The GitHub deploy role can't read Parameter Store, like the real one.
FAKE_SSM_DENIED=1 run_fails "$SCRIPTS/deploy.sh" --yes --skip-install --no-github
said "AccessDeniedException"
before="$(lines "$FAKE_AWS_LOG")"
FAKE_SSM_DENIED=1 run "$SCRIPTS/deploy.sh" --yes --skip-install --no-github --skip-secrets-check
[[ "$(tail -n +"$((before + 1))" "$FAKE_AWS_LOG" | grep -c '"ssm"' || true)" == 0 ]] \
  || fail "--skip-secrets-check still called Parameter Store"
grep -q -- 'deploy.sh --yes --no-github --skip-secrets-check' "$SCRIPTS/../.github/workflows/deploy.yml" \
  || fail "the Deploy workflow doesn't pass --skip-secrets-check"
pass "the GitHub deploy skips the Parameter Store check its role can't make"

echo "status.sh"
before="$(lines "$FAKE_AWS_LOG")"
run "$SCRIPTS/status.sh"
[[ "$(writes_since "$before")" == 0 ]] || fail "status changed something"
said "$API: UPDATE_COMPLETE"; said "answering"; said "Last deploy: "
said "https://notesbynerds.nikhilamin.com: PENDING_VERIFICATION"
pass "shows the stacks, the API, the site and its address, and changes nothing"

echo "access.sh"
run "$SCRIPTS/access.sh" grant ravi --yes
[[ "$(state '.users["notes-by-nerds-ravi"].groups | join(",")')" == notes-by-nerds-viewers ]] || fail "ravi isn't a viewer"
ls "$KEY_DIR"/notes-by-nerds-ravi-access-key-*.csv >/dev/null 2>&1 || fail "no key file"
[[ "$(stat -c %a "$KEY_DIR"/notes-by-nerds-ravi-access-key-*.csv)" == 600 ]] || fail "the key file isn't private"
state '.policies["notes-by-nerds-people-viewer"].versions[-1]' \
  | jq -e '.. | strings | select(. == "arn:aws:logs:ap-southeast-2:123456789012:log-group:/notes-by-nerds/api*")' >/dev/null \
  || fail "the viewer policy isn't limited to the API's log group"
! state '.policies | tostring' | grep -qiE 'ssm|secretsmanager|kms:Decrypt' || fail "a person's policy touches the secrets"
run "$SCRIPTS/access.sh" grant ravi operator --yes
[[ "$(state '.users["notes-by-nerds-ravi"].groups | join(",")')" == notes-by-nerds-operators ]] || fail "ravi isn't an operator"
run "$SCRIPTS/access.sh" list
said "ravi: operator"
run "$SCRIPTS/access.sh" revoke ravi --yes
[[ "$(state '.users["notes-by-nerds-ravi"] // "gone"')" == gone ]] || fail "ravi wasn't removed"
pass "grants, changes, lists and revokes access, with a private key file and no access to the secrets"

echo "teardown.sh"
before="$(lines "$FAKE_AWS_LOG")"
run "$SCRIPTS/teardown.sh" --dry-run
[[ "$(writes_since "$before")" == 0 ]] || fail "teardown --dry-run sent a write call"
pass "--dry-run changes nothing"
run "$SCRIPTS/teardown.sh" --yes
[[ "$(state '[.stacks | has("NotesByNerds-Api", "NotesByNerds-Site")] | any')" == false ]] || fail "the API or site is still there"
[[ "$(state '.apps | length')" == 0 ]] || fail "the Amplify app is still there"
[[ "$(jq length "$WORK/cloudflare.json")" == 0 ]] || fail "the DNS records are still in Cloudflare"
jq -e 'select(.args[:3] == ["variable", "delete", "AWS_DEPLOY_ROLE_ARN"])' "$FAKE_GH_LOG" >/dev/null || fail "didn't stop deploys"
[[ "$(state '.params | length')" == 2 && "$(state '.stacks | has("NotesByNerds-GitHubDeploy")')" == true ]] \
  || fail "deleted the secrets or the GitHub role"
pass "takes the site and API offline, deletes the DNS records, stops deploys, keeps secrets and role"

run "$SCRIPTS/setup.sh" --yes
new_app="$(state '.stacks["NotesByNerds-Site"].outputs.AppId')"
[[ -n "$new_app" && "$new_app" != "$app_id" && "$(state ".apps[\"$new_app\"].jobs[-1].status")" == SUCCEED ]] \
  || fail "setup didn't bring the site back"
[[ "$(jq length "$WORK/cloudflare.json")" == 2 ]] || fail "setup didn't put the DNS records back"
pass "setup.sh brings it back, with the domain and DNS records"

printf 'no\nno\n' | "$SCRIPTS/teardown.sh" --everything --yes > "$WORK/out.txt" 2>&1 || { cat "$WORK/out.txt"; fail "teardown --everything failed"; }
[[ "$(state '.params | length')" == 2 && "$(state '.stacks | has("CDKToolkit")')" == true ]] \
  || fail "deleted the secrets or the bootstrap without the typed word"
pass "--everything keeps the secrets and the bootstrap unless their names are typed"
run "$SCRIPTS/setup.sh" --yes
printf 'secrets\nCDKToolkit\n' | "$SCRIPTS/teardown.sh" --everything --yes > "$WORK/out.txt" 2>&1 || { cat "$WORK/out.txt"; fail "teardown --everything failed"; }
[[ "$(state '.stacks | length')" == 0 && "$(state '.params | length')" == 0 && "$(state '.buckets | length')" == 0 \
   && "$(state '.oidc | length')" == 0 && "$(state '.groups | length')" == 0 ]] || { cat "$WORK/out.txt"; fail "something is left: $(cat "$FAKE_AWS_STATE")"; }
pass "--everything with the typed names removes every stack, the secrets, the CDK bucket and the access groups"

echo "settings"
rm -f "$FAKE_AWS_STATE" "$WORK/cloudflare.json"
printf 'DOMAIN=none\nREGION=$(touch %s/ran)\n' "$WORK" > "$WORK/settings.env"
AWS_SETTINGS="$WORK/settings.env" run "$SCRIPTS/status.sh"
[[ ! -e "$WORK/ran" ]] || fail "a settings file ran a command"
said 'Region: $(touch'
printf 'DOMAIN=none\nEXPECTED_ACCOUNT=123456789012\n' > "$WORK/settings.env"
before_npx="$(lines "$FAKE_NPX_LOG")"; : > "$FAKE_GH_LOG"
AWS_SETTINGS="$WORK/settings.env" MONGO_URL="$MONGO" run "$SCRIPTS/setup.sh" --yes
[[ "$(state '[.apps[].domains | length] | add')" == 0 ]] || fail "added a domain with DOMAIN=none"
since "$FAKE_NPX_LOG" "$before_npx" | jq -e 'select(.args[0] == "cdk" and .args[1] == "deploy" and .env.SITE_DOMAIN == "")' >/dev/null \
  || fail "the CDK got a domain with DOMAIN=none"
jq -e 'select(.args[:3] == ["variable", "set", "SITE_DOMAIN"] and .args[4] == "none")' "$FAKE_GH_LOG" >/dev/null \
  || fail "SITE_DOMAIN isn't none in GitHub"
pass "DOMAIN=none skips the custom address everywhere; a settings file is read, never run"
EXPECTED_ACCOUNT=999999999999 run_fails "$SCRIPTS/status.sh"
said "but EXPECTED_ACCOUNT is 999999999999"
pass "stops when signed in to another account than EXPECTED_ACCOUNT"

rm -f "$FAKE_AWS_STATE"
echo '{"oidc": ["arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"]}' > "$FAKE_AWS_STATE"
before_npx="$(lines "$FAKE_NPX_LOG")"
MONGO_URL="$MONGO" NO_GH=1 run "$SCRIPTS/setup.sh" --yes --no-github
since "$FAKE_NPX_LOG" "$before_npx" | jq -e 'select(.args[1] == "deploy" and (.args | index("NotesByNerds-GitHubDeploy")) and .env.GITHUB_OIDC_PROVIDER_EXISTS == "true")' >/dev/null \
  || fail "didn't reuse the GitHub sign-in provider that was already there"
said "AWS_DEPLOY_ROLE_ARN   arn:aws:iam::123456789012:role/notes-by-nerds-github-deploy"
pass "reuses an existing GitHub sign-in provider; --no-github prints the variables instead"

echo
echo "All $passed checks passed."
