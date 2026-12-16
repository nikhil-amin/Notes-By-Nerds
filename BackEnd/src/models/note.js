const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
    title: {
        type: String,
        trim: true,
        required: [true, 'Book Title can\'t be empty'],
        maxlength: [200, 'Book Title is too long'],
    },
    author: {
        type: String,
        trim: true,
        required: [true, 'Book Author can\'t be empty'],
        maxlength: [200, 'Book Author is too long'],
    },
    // Optional course or subject, shown as a tag on the listing (for example "DBMS").
    subject: {
        type: String,
        trim: true,
        maxlength: [60, 'Subject is too long'],
        default: '',
    },
    // Price in rupees. 0 means the notes are free to donate.
    price: {
        type: Number,
        min: [0, 'Price can\'t be negative'],
        max: [100000, 'Price is too high'],
        default: 0,
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    // Copied from the owner's account when the note is listed, so buyers can get in touch.
    uploaderName: { type: String, required: true },
    uploaderEmail: { type: String, required: true },
}, { timestamps: { createdAt: 'uploadedOn', updatedAt: 'lastModified' } });

noteSchema.set('toJSON', {
    transform(doc, ret) {
        delete ret.__v;
        return ret;
    },
});

module.exports = mongoose.models.Note || mongoose.model('Note', noteSchema);
