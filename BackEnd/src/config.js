const fs = require('node:fs');
const path = require('node:path');

// Load BackEnd/.env when it exists. Real environment variables win.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function required(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable ${name}. See BackEnd/.env.example.`);
    }
    return value;
}

function load() {
    const jwtSecret = required('JWT_SECRET');
    if (jwtSecret.length < 32) {
        throw new Error('JWT_SECRET must be at least 32 characters long.');
    }
    return {
        port: Number(process.env.PORT) || 3000,
        mongoUrl: required('MONGO_URL'),
        jwtSecret,
        jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
        authAttemptLimit: Number(process.env.AUTH_ATTEMPT_LIMIT) || 20,
        corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:4200,http://127.0.0.1:4200')
            .split(',')
            .map((origin) => origin.trim())
            .filter(Boolean),
    };
}

module.exports = { load };
