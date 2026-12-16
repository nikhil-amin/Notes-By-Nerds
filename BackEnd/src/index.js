const mongoose = require('mongoose');

const { load } = require('./config');
const { createApp } = require('./app');

async function main() {
    const config = load();

    await mongoose.connect(config.mongoUrl);
    console.log('MongoDB connection for Notes By Nerds succeeded.');

    const app = createApp(config);
    const server = app.listen(config.port, () => console.log(`Server started at port : ${config.port}`));

    const shutdown = async () => {
        server.close();
        await mongoose.disconnect();
        process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
