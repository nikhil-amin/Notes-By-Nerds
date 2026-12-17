// AWS Lambda entry point. API Gateway sends every /api request here, and the same
// Express app that runs locally (src/index.js) answers it.
const mongoose = require('mongoose');
const serverless = require('serverless-http');

const { load } = require('./config');
const { createApp } = require('./app');
const { loadSecrets } = require('./secrets');

// Set up once per Lambda instance and reused while the instance stays warm, so a request
// doesn't open a new MongoDB connection. A small pool keeps the total number of connections
// well under the MongoDB Atlas free cluster's limit of 500, even with many instances.
let ready;

async function init() {
    await loadSecrets();
    const config = load();
    await mongoose.connect(config.mongoUrl, {
        maxPoolSize: 3,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 5000,
    });
    return serverless(createApp(config));
}

async function handler(event, context) {
    if (!ready) {
        // If set-up fails (say the database is unreachable), try again on the next request.
        ready = init().catch((err) => {
            ready = undefined;
            throw err;
        });
    }
    const handle = await ready;
    return handle(event, context);
}

module.exports = { handler };
