const express = require('express');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');

const User = require('../models/user');
const { requireAuth } = require('../middleware/auth');

function authRoutes(config) {
    const router = express.Router();

    // Slow down password guessing: by default 20 sign-in or sign-up attempts per 15 minutes per IP.
    const limiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: config.authAttemptLimit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: ['Too many attempts. Please try again in a few minutes.'],
    });

    const asString = (value) => (typeof value === 'string' ? value : undefined);

    router.post('/register', limiter, async (req, res) => {
        const user = new User({
            fullName: asString(req.body.fullName),
            email: asString(req.body.email),
            password: asString(req.body.password),
            city: asString(req.body.city),
        });
        await user.save();
        res.status(201).json(user);
    });

    router.post('/authenticate', limiter, async (req, res) => {
        const email = asString(req.body.email);
        const password = asString(req.body.password);
        if (!email || !password) {
            return res.status(400).json({ message: 'Email and password are required.' });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');
        if (!user || !(await user.verifyPassword(password))) {
            return res.status(401).json({ message: 'Wrong email or password.' });
        }

        const token = jwt.sign({ _id: user._id.toString() }, config.jwtSecret, {
            algorithm: 'HS256',
            expiresIn: config.jwtExpiresIn,
        });
        return res.json({ token });
    });

    router.get('/userProfile', requireAuth(config.jwtSecret), async (req, res) => {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ status: false, message: 'User record not found.' });
        }
        return res.json({
            status: true,
            user: { fullName: user.fullName, email: user.email, city: user.city },
        });
    });

    return router;
}

module.exports = authRoutes;
