const express = require('express');
const { rateLimit } = require('express-rate-limit');

const Feedback = require('../models/feedback');

function feedbackRoutes() {
    const router = express.Router();

    const limiter = rateLimit({
        windowMs: 60 * 60 * 1000,
        limit: 10,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: ['Too many messages. Please try again later.'],
    });

    router.post('/', limiter, async (req, res) => {
        const feedback = await Feedback.create({
            name: req.body.name,
            email: req.body.email,
            message: req.body.message,
        });
        res.status(201).json({ _id: feedback._id });
    });

    return router;
}

module.exports = feedbackRoutes;
