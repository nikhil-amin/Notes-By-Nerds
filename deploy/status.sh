#!/usr/bin/env bash
# Shows what Notes-By-Nerds has on AWS right now and roughly what it costs a month. Changes nothing.
#
#   ./status.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { sed -n '2,4p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
parse_common_flags "$@"
for arg in ${REST_ARGS[@]+"${REST_ARGS[@]}"}; do
  case "$arg" in -h|--help) usage ;; *) warn "unknown option $arg"; usage 1 ;; esac
done
preflight

step "Stacks (AWS CloudFormation)"
for stack in CDKToolkit "$GITHUB_STACK" "$SITE_STACK" "$API_STACK"; do
  say "  $stack: $(stack_status "$stack" | grep . || echo "not there")"
done

step "Secrets in Parameter Store"
for name in MONGO_URL JWT_SECRET; do
  if exists ssm get-parameter --name "${PARAM_PATH}${name}"; then
    say "  ${PARAM_PATH}${name}: set, last changed $(aws_read ssm get-parameter --name "${PARAM_PATH}${name}" \
      | jq -r '.Parameter.LastModifiedDate | tostring | .[:10]')"
  else
    say "  ${PARAM_PATH}${name}: not set (./setup.sh asks for it)"
  fi
done

step "API"
api_url="$(stack_output "$API_STACK" ApiUrl)"
fn="$(stack_output "$API_STACK" FunctionName)"
if [[ -n "$api_url" ]]; then
  if "$CURL_BIN" -fsS -o /dev/null --max-time 15 "$api_url/api/health" 2>/dev/null; then
    say "  $api_url: answering"
  else
    say "  $api_url: not answering /api/health right now"
  fi
  concurrency="$(aws_read lambda get-function-concurrency --function-name "$fn" | jq -r '.ReservedConcurrentExecutions // empty')"
  [[ "$concurrency" == 0 ]] && say "  Switched off (reserved concurrency 0). Switch it back on: aws lambda delete-function-concurrency --function-name $fn"
  say "  Logs: CloudWatch > Log groups > $LOG_GROUP, or: aws logs tail $LOG_GROUP --follow --region $REGION"
else
  say "  Not deployed"
fi

step "Site"
app_id="$(stack_output "$SITE_STACK" AppId)"
if [[ -n "$app_id" ]]; then
  say "  $(stack_output "$SITE_STACK" SiteUrl)"
  last="$(aws_read amplify list-jobs --app-id "$app_id" --branch-name "$SITE_BRANCH" --max-items 1 \
    | jq -r '.jobSummaries[0] // empty | "\(.status), \(.startTime | tostring | .[:16])"')"
  say "  Last deploy: ${last:-none yet}"
  if [[ -n "$DOMAIN" ]]; then
    if exists amplify get-domain-association --app-id "$app_id" --domain-name "$DNS_ZONE"; then
      say "  https://$DOMAIN: $(aws_read amplify get-domain-association --app-id "$app_id" --domain-name "$DNS_ZONE" \
        | jq -r '.domainAssociation.domainStatus') (AVAILABLE means it works; ./setup.sh shows the DNS records again)"
    else
      say "  https://$DOMAIN: not added yet (./setup.sh adds it)"
    fi
  fi
else
  say "  Not deployed"
fi

step "Access"
people="$(aws_read iam list-users --path-prefix "$PEOPLE_PATH" | jq -r '[.Users[].UserName | sub("^'"$APP"'-"; "")] | join(", ")')"
say "  People (access.sh): ${people:-nobody}. Team members invited in AWS Settings aren't shown here."
role="$(stack_output "$GITHUB_STACK" DeployRoleArn)"
say "  GitHub deploys: ${role:+through $role}${role:-not set up}"

step "Rough monthly cost"
say "  About \$0 while traffic stays small. Lambda, API Gateway and Amplify bill per request, build and"
say "  GB served, and their free tiers cover a small site; Parameter Store's standard parameters are free."
say "  MongoDB Atlas's M0 cluster is free. AWS Settings > Billing has the real numbers."
