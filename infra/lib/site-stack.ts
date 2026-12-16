import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib';
import { CfnApp, CfnBranch } from 'aws-cdk-lib/aws-amplify';
import type { Construct } from 'constructs';

/** The Amplify branch that serves the live site. */
export const SITE_BRANCH = 'main';

/**
 * The Angular site on AWS Amplify Hosting. The app isn't connected to GitHub: deploy/deploy.sh
 * builds the site (locally or in GitHub Actions) and uploads it, so the API's address can be
 * built in, and the site and the API always go out together.
 */
export class SiteStack extends Stack {
  /** The site's amplifyapp.com address, like https://main.d1abc.amplifyapp.com */
  readonly defaultOrigin: string;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const app = new CfnApp(this, 'App', {
      name: 'notes-by-nerds',
      description: 'Notes-By-Nerds website (Angular)',
      platform: 'WEB',
      // The Angular router handles every page, so any address that isn't a file gets index.html.
      customRules: [
        {
          source: '</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|webmanifest)$)([^.]+$)/>',
          target: '/index.html',
          status: '200',
        },
      ],
    });

    new CfnBranch(this, 'Branch', {
      appId: app.attrAppId,
      branchName: SITE_BRANCH,
      stage: 'PRODUCTION',
      enableAutoBuild: false,
    });

    this.defaultOrigin = `https://${SITE_BRANCH}.${app.attrDefaultDomain}`;

    new CfnOutput(this, 'AppId', { value: app.attrAppId });
    new CfnOutput(this, 'SiteUrl', { description: "The site's amplifyapp.com address.", value: this.defaultOrigin });
  }
}
