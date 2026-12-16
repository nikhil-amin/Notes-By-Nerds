const mongoose = require('mongoose');

const feedbackSchema = new mongoose.Schema({
    name: {
        type: String,
        trim: true,
        required: [true, 'Name can\'t be empty'],
        maxlength: [100, 'Name is too long'],
    },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        required: [true, 'Email can\'t be empty'],
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid e-mail.'],
        maxlength: [254, 'Email is too long'],
    },
    message: {
        type: String,
        trim: true,
        required: [true, 'Message can\'t be empty'],
        maxlength: [2000, 'Message is too long'],
    },
}, { timestamps: true });

module.exports = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
