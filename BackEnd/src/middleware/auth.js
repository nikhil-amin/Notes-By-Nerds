const jwt = require('jsonwebtoken');

// Checks the "Authorization: Bearer <token>" header and puts the user id on req.userId.
function requireAuth(jwtSecret) {
    return (req, res, next) => {
        const header = req.get('authorization') || '';
        const [scheme, token] = header.split(' ');
        if (scheme !== 'Bearer' || !token) {
            return res.status(401).json({ auth: false, message: 'No token provided.' });
        }
        try {
            const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
            req.userId = payload._id;
            return next();
        } catch {
            return res.status(401).json({ auth: false, message: 'Token authentication failed.' });
        }
    };
}

module.exports = { requireAuth };
