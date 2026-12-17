#!/usr/bin/env bash
# Puts the current code online: the API (AWS Lambda) first, then the site (AWS Amplify), built with
# the API's address. setup.sh runs it at the end, and the Deploy workflow runs it after every merge.
#
#   ./deploy.sh --dry-run        build everything and show what would go out, change nothing on AWS
#   ./deploy.sh                  deploy
#   ./deploy.sh --site-only      upload the site again without touching the API
#   ./deploy.sh --skip-install   use the packages already installed (faster when nothing changed)
#   ./deploy.sh --yes            don't ask before changes to permissions
#   ./deploy.sh --skip-secrets-check   for GitHub deploys: don't look in Parameter Store first
#
# Needs the secrets in Parameter Store (setup.sh asks for them) and Node.js 22 with npm, plus zip.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

SITE_ONLY=0
SKIP_INSTALL=0
SKIP_SECRETS_CHECK=0
WORK=""

usage() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

parse_common_flags "$@"
set -- ${REST_ARGS[@]+"${REST_ARGS[@]}"}
while (($#)); do
  case "$1" in
    --site-only) SITE_ONLY=1 ;;
    --skip-install) SKIP_INSTALL=1 ;;
    --skip-secrets-check) SKIP_SECRETS_CHECK=1 ;;
    --from-setup) QUIET=1 ;;
    -h|--help) usage ;;
    *) warn "unknown option $1"; usage 1 ;;
  esac
  shift
done

cleanup() { [[ -n "$WORK" ]] && rm -rf "$WORK"; return 0; }
trap cleanup EXIT

check_secrets() {
  step "Secrets in Parameter Store ($PARAM_PATH)"
  # The GitHub deploy role isn't allowed to read Parameter Store, so the secrets stay out of
  # reach of a workflow run. The health check at the end still shows whether the API has them.
  if (( SKIP_SECRETS_CHECK )); then
    note "Not checked here (--skip-secrets-check); the API's health check at the end covers it"
    return 0
  fi
  local name missing=()
  for name in MONGO_URL JWT_SECRET; do
    exists ssm get-parameter --name "${PARAM_PATH}${name}" || missing+=("$name")
  done
  if (( ${#missing[@]} )); then
    (( DRY_RUN )) && { note "[dry run] ${missing[*]} not set yet; setup.sh asks for them first"; return 0; }
    die "${missing[*]} isn't in Parameter Store yet. Run ./setup.sh, which asks for it."
  fi
  ok "MONGO_URL and JWT_SECRET are there"
}

install_packages() {
  step "Packages"
  if (( SKIP_INSTALL )); then note "Skipped (--skip-install)"; return 0; fi
  (( SITE_ONLY )) || npm_install BackEnd
  npm_install infra
  npm_install FrontEnd
}

deploy_api() {
  local stacks=("$SITE_STACK" "$API_STACK")
  if (( SITE_ONLY )); then
    stacks=("$SITE_STACK")
    [[ -n "$(stack_status "$SITE_STACK")" ]] || die "the site isn't set up yet. Run ./setup.sh."
  fi
  step "API and site settings (AWS CDK: ${stacks[*]})"
  if (( DRY_RUN )); then
    local log
    log="$(cdk synth --quiet "${stacks[@]}" --exclusively 2>&1)" || { printf '%s\n' "$log" >&2; die "the stacks don't build"; }
    ok "The stacks build (cdk synth)"
    note "[dry run] cdk deploy ${stacks[*]} --exclusively"
    return 0
  fi
  local approval=broadening
  (( ASSUME_YES )) && approval=never
  cdk deploy "${stacks[@]}" --exclusively --require-approval "$approval" --progress events
  ok "Deployed"
}

build_site() {
  step "Build the site"
  API_URL="$(stack_output "$API_STACK" ApiUrl)"
  if [[ -z "$API_URL" ]]; then
    (( DRY_RUN )) || die "the API's address isn't known. Is $API_STACK deployed? Run ./setup.sh."
    API_URL="https://example.execute-api.$REGION.amazonaws.com"
    note "[dry run] the API isn't there yet, so this build uses a stand-in address"
  fi
  [[ "$API_URL" =~ ^https://[A-Za-z0-9.-]+$ ]] || die "the API's address looks wrong: $API_URL"
  (cd "$REPO_ROOT/FrontEnd" && "$NPX_BIN" --no-install ng build --define "NBN_API_URL='$API_URL'" >/dev/null)
  local dist="$REPO_ROOT/FrontEnd/dist/notes-by-nerds/browser"
  [[ -f "$dist/index.html" ]] || die "the build has no $dist/index.html"
  WORK="$(mktemp -d)"
  (cd "$dist" && zip -qr "$WORK/site.zip" .)
  ok "Built with the API at $API_URL ($(du -h "$WORK/site.zip" | cut -f1) zipped)"
}

upload_site() {
  step "Upload the site to Amplify"
  local app_id job
  app_id="$(stack_output "$SITE_STACK" AppId)"
  if (( DRY_RUN )); then
    note "[dry run] aws amplify create-deployment --app-id ${app_id:-<new app>} --branch-name $SITE_BRANCH, upload, start-deployment"
    return 0
  fi
  [[ -n "$app_id" ]] || die "the Amplify app isn't known. Is $SITE_STACK deployed?"
  job="$(aws_write amplify create-deployment --app-id "$app_id" --branch-name "$SITE_BRANCH")"
  # The upload address is signed; pass it to curl in a config file, so it isn't on a command line.
  "$CURL_BIN" -fsS --retry 3 -X PUT -H 'Content-Type: application/zip' --upload-file "$WORK/site.zip" \
    -K <(jq -r '"url = \"\(.zipUploadUrl)\""' <<<"$job") >/dev/null
  local job_id
  job_id="$(jq -r .jobId <<<"$job")"
  aws_write amplify start-deployment --app-id "$app_id" --branch-name "$SITE_BRANCH" --job-id "$job_id" >/dev/null
  wait_for "Amplify deploy $job_id" .job.summary.status "SUCCEED|FAILED|CANCELLED" \
    amplify get-job --app-id "$app_id" --branch-name "$SITE_BRANCH" --job-id "$job_id"
  [[ "$(aws_read amplify get-job --app-id "$app_id" --branch-name "$SITE_BRANCH" --job-id "$job_id" \
    | jq -r .job.summary.status)" == SUCCEED ]] || die "Amplify didn't publish the site. See the app's deploys in the Amplify console."
}

# Checks the API and the site answer. A first deploy can take a minute before both do.
check_online() {
  step "Check it answers"
  (( DRY_RUN )) && { note "[dry run] would check $API_STACK's /api/health and the site"; return 0; }
  local site
  site="$(stack_output "$SITE_STACK" SiteUrl)"
  "$CURL_BIN" -fsS --retry 6 --retry-delay 10 --retry-all-errors -o /dev/null "$API_URL/api/health" \
    || die "the API at $API_URL/api/health doesn't answer. ./status.sh shows where to find its logs."
  ok "API: $API_URL/api/health"
  "$CURL_BIN" -fsS --retry 6 --retry-delay 10 --retry-all-errors -o /dev/null "$site/" \
    || die "the site at $site doesn't answer"
  ok "Site: $site"
  if [[ -n "$DOMAIN" ]] && "$CURL_BIN" -fsS -o /dev/null --max-time 10 "https://$DOMAIN/" 2>/dev/null; then
    ok "Site: https://$DOMAIN"
  fi
}

if [[ -n "${QUIET:-}" ]]; then preflight quiet; else preflight; fi
need_node
command -v zip >/dev/null || die "zip isn't installed. See deploy/README.md."
check_secrets
install_packages
deploy_api
build_site
upload_site
check_online
step "Done"
