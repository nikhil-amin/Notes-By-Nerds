#!/usr/bin/env bash
# Takes Notes-By-Nerds offline, or removes all of it from AWS.
#
#   ./teardown.sh --dry-run        show what it would do, change nothing
#   ./teardown.sh                  take it offline: delete the API and the site, and stop deploys
#   ./teardown.sh --everything     take it offline, then also offer to delete the secrets, the GitHub
#                                  deploy role, the AWS CDK bootstrap and everyone's access
#   ./teardown.sh --no-github      don't clear AWS_DEPLOY_ROLE_ARN in GitHub even if the GitHub CLI is signed in
#   ./teardown.sh --yes            don't ask the plain yes/no questions (deleting data still needs typing)
#
# Taking it offline saves very little: an idle API and site cost close to nothing. It's for when you
# want the site gone for a while. Your notes and accounts stay in MongoDB Atlas, the secrets stay in
# Parameter Store, and ./setup.sh brings it all back. The site's amplifyapp.com address changes when
# it comes back, and setup.sh puts the new DNS records in Cloudflare or prints them.
#
# With CLOUDFLARE_API_TOKEN set, it also deletes the site's DNS records in Cloudflare. Without it, it
# lists them for you to delete. Nothing here touches MongoDB Atlas; deploy/README.md says how.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

EVERYTHING=0

usage() { sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }

parse_common_flags "$@"
set -- ${REST_ARGS[@]+"${REST_ARGS[@]}"}
while (($#)); do
  case "$1" in
    --everything) EVERYTHING=1 ;;
    -h|--help) usage ;;
    *) warn "unknown option $1"; usage 1 ;;
  esac
  shift
done

DNS_RECORDS=""

# Reads the site's DNS records before the site (and its domain) is deleted.
read_dns_records() {
  [[ -n "$DOMAIN" ]] || return 0
  local app_id
  app_id="$(stack_output "$SITE_STACK" AppId)"
  [[ -n "$app_id" ]] || return 0
  if exists amplify get-domain-association --app-id "$app_id" --domain-name "$DNS_ZONE"; then
    DNS_RECORDS="$(aws_read amplify get-domain-association --app-id "$app_id" --domain-name "$DNS_ZONE" \
      | amplify_dns_records)"
  fi
}

app_down() {
  step "The API ($API_STACK)"
  delete_stack "$API_STACK"
  step "The site ($SITE_STACK), with its address $DOMAIN"
  delete_stack "$SITE_STACK"
}

dns_down() {
  [[ -n "$DNS_RECORDS" ]] || return 0
  step "DNS records in Cloudflare ($DNS_ZONE)"
  local name value zone id
  if [[ -z "${CLOUDFLARE_API_TOKEN:-}" ]]; then
    note "Delete these CNAME records in Cloudflare, DNS for $DNS_ZONE, so the names don't point at"
    note "addresses AWS may give to someone else (or set CLOUDFLARE_API_TOKEN and run this again):"
    while read -r name value; do note "  $name  ->  $value"; done <<<"$DNS_RECORDS"
    return 0
  fi
  zone="$(cloudflare "zones?name=$DNS_ZONE" | jq -r '.result[0].id // empty')"
  [[ -n "$zone" ]] || die "Cloudflare has no zone $DNS_ZONE that this token can see"
  while read -r name value; do
    id="$(cloudflare "zones/$zone/dns_records?type=CNAME&name=$name" | jq -r '.result[0].id // empty')"
    if [[ -z "$id" ]]; then ok "$name was already gone"
    elif (( DRY_RUN )); then note "[dry run] would delete $name"
    else cloudflare "zones/$zone/dns_records/$id" -X DELETE >/dev/null; ok "Deleted $name"; fi
  done <<<"$DNS_RECORDS"
}

github_down() {
  step "GitHub deploys"
  if (( !GITHUB )); then
    note "The GitHub CLI isn't signed in here, so delete the AWS_DEPLOY_ROLE_ARN variable in $GITHUB_REPO"
    note "yourself (Settings > Secrets and variables > Actions > Variables). Deploys skip while it's gone."
    return 0
  fi
  if (( DRY_RUN )); then note "[dry run] would delete the AWS_DEPLOY_ROLE_ARN variable"; return 0; fi
  "$GH_BIN" variable delete AWS_DEPLOY_ROLE_ARN --repo "$GITHUB_REPO" </dev/null || true
  ok "Cleared AWS_DEPLOY_ROLE_ARN, so the Deploy workflow skips until setup.sh sets it again"
}

secrets_down() {
  step "Secrets in Parameter Store ($PARAM_PATH)"
  local names
  names="$(aws_read ssm get-parameters-by-path --path "$PARAM_PATH" | jq -r '.Parameters[].Name')"
  [[ -n "$names" ]] || { ok "None"; return 0; }
  # shellcheck disable=SC2001  # indents every line
  sed 's/^/    /' <<<"$names"
  if confirm_typed secrets "This deletes the database connection string and the JWT secret. The data in Atlas stays."; then
    # shellcheck disable=SC2086  # one name per word
    aws_write ssm delete-parameters --names $names >/dev/null
    ok "Deleted"
  else
    note "Kept. Standard parameters are free."
  fi
}

github_role_down() {
  step "The GitHub deploy role ($GITHUB_STACK)"
  [[ -n "$(stack_status "$GITHUB_STACK")" ]] || { ok "Isn't there"; return 0; }
  confirm "Delete it? GitHub Actions can't deploy until setup.sh makes it again." || { note "Kept."; return 0; }
  delete_stack "$GITHUB_STACK"
}

bootstrap_down() {
  step "AWS CDK bootstrap (CDKToolkit)"
  [[ -n "$(stack_status CDKToolkit)" ]] || { ok "Isn't there"; return 0; }
  local stack bucket
  # The stacks the CDK made are deleted through its roles, so those go first.
  for stack in "$API_STACK" "$SITE_STACK" "$GITHUB_STACK"; do
    if (( !DRY_RUN )) && [[ -n "$(stack_status "$stack")" ]]; then
      note "Kept, because $stack is still there and AWS deletes it through the bootstrap's roles."
      return 0
    fi
  done
  bucket="$(stack_output CDKToolkit BucketName)"
  confirm_typed CDKToolkit "This deletes the AWS CDK's bucket and roles in $REGION. Any other CDK app in this
account and Region would stop deploying too. It costs a few cents a month at most if you keep it." \
    || { note "Kept."; return 0; }
  delete_stack CDKToolkit
  # The bootstrap keeps its bucket when the stack goes, so it's emptied (every version) and deleted here.
  if [[ -n "$bucket" ]] && exists s3api head-bucket --bucket "$bucket"; then
    local batch
    while :; do
      batch="$(aws_read s3api list-object-versions --bucket "$bucket" --max-items 1000 \
        | jq -c '{Objects: [((.Versions // [])[], (.DeleteMarkers // [])[]) | {Key, VersionId}], Quiet: true}')"
      [[ "$(jq '.Objects | length' <<<"$batch")" != 0 ]] || break
      aws_write s3api delete-objects --bucket "$bucket" --delete "$batch" >/dev/null
      (( ! DRY_RUN )) || break
    done
    aws_write s3api delete-bucket --bucket "$bucket"
    ok "Deleted the bucket $bucket"
  fi
}

preflight
say
if (( EVERYTHING )); then
  say "This takes Notes-By-Nerds off AWS. The site goes offline. You'll be asked before each thing that"
  say "can't be made again as it was: the secrets and the CDK bootstrap. Data in MongoDB Atlas stays."
else
  say "This takes Notes-By-Nerds offline until you run setup.sh again. The secrets, the GitHub deploy"
  say "role, people's access and the data in MongoDB Atlas stay as they are."
fi
confirm "Go ahead?" || die "Stopped. Nothing was changed."

read_dns_records
app_down
dns_down
github_down
if (( EVERYTHING )); then
  secrets_down
  github_role_down
  step "People's access"
  "$SCRIPT_DIR/access.sh" remove-all "$( (( DRY_RUN )) && echo --dry-run || echo --yes )"
  bootstrap_down
fi

step "Done"
(( EVERYTHING )) || say "  To bring it back:  ./setup.sh"
say "  ./status.sh shows what's left. The AWS project itself is closed in AWS Settings > Projects,"
say "  and the database in MongoDB Atlas (deploy/README.md says how), if you want those gone too."
