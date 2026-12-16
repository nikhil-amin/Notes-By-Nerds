const express = require('express');
const mongoose = require('mongoose');

const Note = require('../models/note');
const User = require('../models/user');
const { requireAuth } = require('../middleware/auth');

function noteRoutes(config) {
    const router = express.Router();
    const auth = requireAuth(config.jwtSecret);

    // Only these fields can be set by the client. Owner and contact details come from the account.
    const editable = (body) => ({
        title: body.title,
        author: body.author,
        subject: typeof body.subject === 'string' ? body.subject : '',
        price: body.price === '' || body.price == null ? 0 : body.price,
    });

    const checkId = (req, res, next) => {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: `No notes record with given id : ${req.params.id}` });
        }
        return next();
    };

    // Loads the note and checks that the signed-in user owns it.
    const loadOwnNote = async (req, res, next) => {
        const note = await Note.findById(req.params.id);
        if (!note) return res.status(404).json({ message: 'Notes not found.' });
        if (!note.owner.equals(req.userId)) {
            return res.status(403).json({ message: 'You can only change your own notes.' });
        }
        req.note = note;
        return next();
    };

    router.get('/', async (req, res) => {
        res.json(await Note.find().sort({ uploadedOn: -1 }));
    });

    router.get('/mine', auth, async (req, res) => {
        res.json(await Note.find({ owner: req.userId }).sort({ uploadedOn: -1 }));
    });

    router.get('/:id', checkId, async (req, res) => {
        const note = await Note.findById(req.params.id);
        if (!note) return res.status(404).json({ message: 'Notes not found.' });
        return res.json(note);
    });

    router.post('/', auth, async (req, res) => {
        const user = await User.findById(req.userId);
        if (!user) return res.status(401).json({ auth: false, message: 'User record not found.' });

        const note = await Note.create({
            ...editable(req.body),
            owner: user._id,
            uploaderName: user.fullName,
            uploaderEmail: user.email,
        });
        return res.status(201).json(note);
    });

    router.put('/:id', auth, checkId, loadOwnNote, async (req, res) => {
        req.note.set(editable(req.body));
        res.json(await req.note.save());
    });

    router.delete('/:id', auth, checkId, loadOwnNote, async (req, res) => {
        await req.note.deleteOne();
        res.json(req.note);
    });

    return router;
}

module.exports = noteRoutes;
