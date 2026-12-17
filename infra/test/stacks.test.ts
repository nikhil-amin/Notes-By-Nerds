import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { ApiStack } from '../lib/api-stack.js';
import { loadConfig } from '../lib/config.js';
import { GitHubDeployStack } from '../lib/github-deploy-stack.js';
import { SiteStack } from '../lib/site-stack.js';

const config = loadConfig({ SITE_DOMAIN: 'notes.example.com' });
const app = new App();
const siteStack = new SiteStack(app, 'Site');
const apiStack = new ApiStack(app, 'Api', { config, siteOrigins: ['https://main.abc.amplifyapp.com'] });
const deployStack = new GitHubDeployStack(app, 'Deploy', { config });
const noDomain = new ApiStack(new App(), 'NoDomain', { config: loadConfig({ SITE_DOMAIN: '' }), siteOrigins: [] });
const site = Template.fromStack(siteStack);
const api = Template.fromStack(apiStack);
const deploy = Template.fromStack(deployStack);

test('the API runs on Node 22 Lambda with the secrets folder and site addresses', () => {
  api.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs22.x',
    Architectures: ['arm64'],
    Handler: 'index.handler',
    Environment: {
      Variables: Match.objectLike({
        SSM_PARAMETER_PATH: '/notes-by-nerds/',
        CORS_ORIGINS: 'https://notes.example.com,https://main.abc.amplifyapp.com',
      }),
    },
  });
});

test('with no domain, no site address is allowed but the ones given', () => {
  Template.fromStack(noDomain).hasResourceProperties('AWS::Lambda::Function', {
    Environment: { Variables: Match.objectLike({ CORS_ORIGINS: '' }) },
  });
});

test('the site is an Amplify app not tied to GitHub, with the Angular router rewrite', () => {
  site.hasResourceProperties('AWS::Amplify::App', {
    Platform: 'WEB',
    Repository: Match.absent(),
    CustomRules: [Match.objectLike({ Target: '/index.html', Status: '200' })],
  });
  site.hasResourceProperties('AWS::Amplify::Branch', { BranchName: 'main', Stage: 'PRODUCTION', EnableAutoBuild: false });
});

test('the deploy role can upload the site but nothing else in Amplify', () => {
  deploy.hasResourceProperties('AWS::IAM::Policy', {
    PolicyDocument: {
      Statement: Match.arrayWith([
        Match.objectLike({
          Action: ['amplify:GetApp', 'amplify:CreateDeployment', 'amplify:StartDeployment', 'amplify:GetJob'],
        }),
      ]),
    },
  });
});

test('the function may read only its own parameter folder', () => {
  // IAM checks GetParametersByPath against the path's ARN with its trailing slash,
  // so a policy that names parameter/notes-by-nerds (no slash) is refused at run time.
  const statements = Object.values(api.findResources('AWS::IAM::Policy')).flatMap(
    (policy: any) => policy.Properties.PolicyDocument.Statement,
  );
  const ssm = statements.filter((s: any) => s.Action === 'ssm:GetParametersByPath');
  assert.equal(ssm.length, 1);
  const arnEnds = ssm[0].Resource.map((r: any) => r['Fn::Join'][1].at(-1));
  assert.deepEqual(arnEnds, [':parameter/notes-by-nerds/', ':parameter/notes-by-nerds/*']);
});

test('every request goes to the function, with a rate cap', () => {
  api.resourceCountIs('AWS::ApiGatewayV2::Api', 1);
  api.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: '$default' });
  api.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
    StageName: '$default',
    AutoDeploy: true,
    DefaultRouteSettings: { ThrottlingRateLimit: 20, ThrottlingBurstLimit: 40 },
  });
});

test('logs are kept for two weeks', () => {
  api.hasResourceProperties('AWS::Logs::LogGroup', { RetentionInDays: 14 });
});

test('only master of the repository can use the deploy role', () => {
  deploy.hasResourceProperties('AWS::IAM::Role', {
    AssumeRolePolicyDocument: {
      Statement: [
        Match.objectLike({
          Action: 'sts:AssumeRoleWithWebIdentity',
          Condition: {
            StringEquals: {
              'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
              'token.actions.githubusercontent.com:sub': 'repo:nikhil-amin/Notes-By-Nerds:ref:refs/heads/master',
            },
          },
        }),
      ],
    },
  });
});

test('config rejects a domain with https:// or a path', () => {
  assert.throws(() => loadConfig({ SITE_DOMAIN: 'https://notes.example.com' }), /no https/);
  assert.throws(() => loadConfig({ SITE_DOMAIN: 'notes.example.com/app' }), /no https/);
});

test('config defaults to Sydney, the notesbynerds subdomain and master', () => {
  const defaults = loadConfig({});
  assert.equal(defaults.region, 'ap-southeast-2');
  assert.equal(defaults.siteDomain, 'notesbynerds.nikhilamin.com');
  assert.equal(defaults.githubBranch, 'master');
});
