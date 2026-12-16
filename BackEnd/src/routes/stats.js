const express = require('express');

const Note = require('../models/note');
const User = require('../models/user');

// Real numbers for the home page, in place of the old hard-coded ones.
function statsRoutes() {
    const router = express.Router();

    router.get('/', async (req, res) => {
        const [students, notes] = await Promise.all([
            User.estimatedDocumentCount(),
            Note.estimatedDocumentCount(),
        ]);
        res.json({ students, notes });
    });

    return router;
}

module.exports = statsRoutes;
