// On AWS Lambda the secrets live in SSM Parameter Store, not in plain environment variables,
// so they never show up in the Lambda console or in CloudFormation.
// When SSM_PARAMETER_PATH is set (for example /notes-by-nerds/), every parameter directly under
// it is copied into process.env by the last part of its name: /notes-by-nerds/MONGO_URL becomes
// MONGO_URL. Variables that are already set win, so a local .env works exactly as before.

function ssmPageFetcher(path) {
    // The AWS SDK ships with the Lambda Node.js runtime, so it isn't a dependency of this app.
    const { SSMClient, GetParametersByPathCommand } = require('@aws-sdk/client-ssm');
    const client = new SSMClient({});
    return (NextToken) =>
        client.send(new GetParametersByPathCommand({ Path: path, WithDecryption: true, NextToken }));
}

async function loadSecrets({ path = process.env.SSM_PARAMETER_PATH, fetchPage } = {}) {
    if (!path) return [];
    const nextPage = fetchPage ?? ssmPageFetcher(path);

    const loaded = [];
    let token;
    do {
        const page = await nextPage(token);
        for (const parameter of page.Parameters ?? []) {
            const name = parameter.Name.split('/').pop();
            if (!process.env[name]) {
                process.env[name] = parameter.Value;
                loaded.push(name);
            }
        }
        token = page.NextToken;
    } while (token);
    return loaded;
}

module.exports = { loadSecrets };
