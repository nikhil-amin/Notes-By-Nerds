import * as path from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import { HttpApi, HttpStage } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';
import type { DeployConfig } from './config.js';

const backendDir = path.resolve(import.meta.dirname, '../../BackEnd');

export interface ApiStackProps extends StackProps {
  config: DeployConfig;
  /** Website addresses allowed to call the API from a browser, besides the site's own domain. */
  siteOrigins: string[];
}

/**
 * The Express API on AWS Lambda, behind an API Gateway HTTP API.
 * Every request under the API's address goes to the one function, and Express routes it.
 */
export class ApiStack extends Stack {
  readonly api: HttpApi;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { config } = props;
    const origins = [...(config.siteDomain ? [`https://${config.siteDomain}`] : []), ...props.siteOrigins];

    const logGroup = new LogGroup(this, 'ApiLogs', {
      logGroupName: '/notes-by-nerds/api',
      retention: RetentionDays.TWO_WEEKS,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const fn = new NodejsFunction(this, 'ApiFunction', {
      description: 'Notes-By-Nerds Express API',
      entry: path.join(backendDir, 'src/lambda.js'),
      handler: 'handler',
      // esbuild bundles the backend and its packages into one file, so no node_modules are
      // uploaded. It runs from BackEnd, so it is a devDependency there (and here, where CDK looks).
      projectRoot: backendDir,
      depsLockFilePath: path.join(backendDir, 'package-lock.json'),
      runtime: Runtime.NODEJS_22_X,
      architecture: Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(15),
      logGroup,
      environment: {
        NODE_ENV: 'production',
        NODE_OPTIONS: '--enable-source-maps',
        SSM_PARAMETER_PATH: config.parameterPath,
        CORS_ORIGINS: origins.join(','),
      },
      bundling: {
        format: OutputFormat.CJS,
        minify: true,
        sourceMap: true,
        target: 'node22',
        // The AWS SDK comes with the Lambda runtime. The others are optional add-ons of the
        // MongoDB driver that this app doesn't use (Kerberos, compression, client-side encryption).
        externalModules: [
          '@aws-sdk/*',
          'kerberos',
          'snappy',
          '@mongodb-js/zstd',
          'mongodb-client-encryption',
          'gcp-metadata',
          'socks',
          'aws4',
        ],
      },
    });

    // Read the secrets (MONGO_URL, JWT_SECRET) from Parameter Store, and nothing else there.
    // For GetParametersByPath, IAM checks the ARN of the path exactly as the function asks for it,
    // trailing slash included (parameter/notes-by-nerds/), so the policy must name that ARN.
    // The /* entry covers anything deeper in the same folder.
    const parameterFolder = config.parameterPath.slice(1); // e.g. notes-by-nerds/
    fn.addToRolePolicy(
      new PolicyStatement({
        actions: ['ssm:GetParametersByPath'],
        resources: [
          this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: parameterFolder }),
          this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: `${parameterFolder}*` }),
        ],
      }),
    );

    this.api = new HttpApi(this, 'HttpApi', {
      apiName: 'notes-by-nerds',
      description: 'Notes-By-Nerds API. CORS is handled by Express (CORS_ORIGINS).',
      defaultIntegration: new HttpLambdaIntegration('ApiIntegration', fn),
      createDefaultStage: false,
    });

    // A cap on requests per second keeps a traffic spike or a misbehaving script from
    // running up the bill. Raise it if real visitors ever get "Too Many Requests".
    new HttpStage(this, 'DefaultStage', {
      httpApi: this.api,
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 20, burstLimit: 40 },
    });

    new CfnOutput(this, 'ApiUrl', {
      description: "The API's address, which deploy.sh builds into the site.",
      value: this.api.apiEndpoint,
    });
    new CfnOutput(this, 'FunctionName', {
      description: 'The Lambda function, for its logs in CloudWatch.',
      value: fn.functionName,
    });
  }
}
