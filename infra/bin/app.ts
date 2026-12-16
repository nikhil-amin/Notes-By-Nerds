#!/usr/bin/env node
import { App, Tags } from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack.js';
import { loadConfig } from '../lib/config.js';
import { GitHubDeployStack } from '../lib/github-deploy-stack.js';
import { SiteStack } from '../lib/site-stack.js';

const app = new App();
const config = loadConfig();
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: config.region };

const site = new SiteStack(app, 'NotesByNerds-Site', { env });
new ApiStack(app, 'NotesByNerds-Api', { env, config, siteOrigins: [site.defaultOrigin] });
new GitHubDeployStack(app, 'NotesByNerds-GitHubDeploy', { env, config });

Tags.of(app).add('app', 'notes-by-nerds');
