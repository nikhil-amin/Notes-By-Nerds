const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema({
    fullName: {
        type: String,
        trim: true,
        required: [true, 'Full name can\'t be empty'],
        maxlength: [100, 'Full name is too long'],
    },
    city: {
        type: String,
        trim: true,
        maxlength: [100, 'City is too long'],
    },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        required: [true, 'Email can\'t be empty'],
        unique: true,
        match: [EMAIL_REGEX, 'Invalid e-mail.'],
        maxlength: [254, 'Email is too long'],
    },
    password: {
        type: String,
        required: [true, 'Password can\'t be empty'],
        minlength: [8, 'Password must be at least 8 characters long'],
        maxlength: [72, 'Password must be at most 72 characters long'],
        select: false,
    },
}, { timestamps: true });

userSchema.pre('save', async function hashPassword() {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.verifyPassword = function verifyPassword(password) {
    return bcrypt.compare(password, this.password);
};

userSchema.set('toJSON', {
    transform(doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
    },
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
