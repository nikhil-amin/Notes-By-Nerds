/**
 * Settings for the AWS setup. deploy/setup.sh and deploy/deploy.sh pass them in from
 * deploy/settings.env, and the Deploy workflow from the repository's variables.
 */
export interface DeployConfig {
  /** AWS Region for everything. New AWS accounts from India are given Asia Pacific (Sydney). */
  region: string;
  /** The site's own address, like notesbynerds.nikhilamin.com. Empty means only the amplifyapp.com address. */
  siteDomain: string;
  /** Folder in SSM Parameter Store that holds MONGO_URL and JWT_SECRET. */
  parameterPath: string;
  /** GitHub repository allowed to deploy, as owner/name. */
  githubRepo: string;
  /** The branch whose merges are deployed. */
  githubBranch: string;
  /** Set to "true" when the AWS account already has GitHub's sign-in provider (OIDC). */
  githubOidcProviderExists: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DeployConfig {
  const siteDomain = (env.SITE_DOMAIN ?? 'notesbynerds.nikhilamin.com').trim().toLowerCase();
  if (siteDomain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(siteDomain)) {
    throw new Error(`SITE_DOMAIN is "${siteDomain}". Use a name like notesbynerds.nikhilamin.com, with no https:// or path.`);
  }
  const parameterPath = env.SSM_PARAMETER_PATH || '/notes-by-nerds/';
  if (!/^\/[\w.-]+(\/[\w.-]+)*\/$/.test(parameterPath)) {
    throw new Error('SSM_PARAMETER_PATH must start and end with a slash, like /notes-by-nerds/.');
  }
  return {
    region: env.AWS_REGION || env.CDK_DEFAULT_REGION || 'ap-southeast-2',
    siteDomain,
    parameterPath,
    githubRepo: env.GITHUB_REPO || 'nikhil-amin/Notes-By-Nerds',
    githubBranch: env.GITHUB_BRANCH || 'master',
    githubOidcProviderExists: env.GITHUB_OIDC_PROVIDER_EXISTS === 'true',
  };
}
