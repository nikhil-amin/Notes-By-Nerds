const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

const { createApp } = require('../src/app');

// Needs a MongoDB to talk to. Start one with: docker run -d -p 27017:27017 mongo:8
const MONGO_URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/notesbynerds-test';

const config = {
    jwtSecret: 'test-secret-that-is-long-enough-for-the-check',
    jwtExpiresIn: '1h',
    corsOrigins: ['http://localhost:4200'],
    authAttemptLimit: 1000,
};
const app = createApp(config);

before(async () => {
    await mongoose.connect(MONGO_URL);
});

beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.model('User').syncIndexes();
});

after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
});

async function signUp(email, fullName = 'Test Nerd') {
    await request(app)
        .post('/api/register')
        .send({ fullName, email, password: 'password123', city: 'Udupi' })
        .expect(201);
    const res = await request(app)
        .post('/api/authenticate')
        .send({ email, password: 'password123' })
        .expect(200);
    return res.body.token;
}

test('register hides the password hash', async () => {
    const res = await request(app)
        .post('/api/register')
        .send({ fullName: 'Asha', email: 'Asha@Example.com', password: 'password123' })
        .expect(201);
    assert.equal(res.body.email, 'asha@example.com');
    assert.equal(res.body.password, undefined);
});

test('register rejects missing fields with readable messages', async () => {
    const res = await request(app).post('/api/register').send({ email: 'x@example.com' }).expect(422);
    assert.ok(res.body.includes('Full name can\'t be empty'));
    assert.ok(res.body.includes('Password can\'t be empty'));
});

test('register rejects a duplicate email', async () => {
    await signUp('dup@example.com');
    const res = await request(app)
        .post('/api/register')
        .send({ fullName: 'Again', email: 'dup@example.com', password: 'password123' })
        .expect(409);
    assert.deepEqual(res.body, ['That email address is already registered.']);
});

test('sign-in fails with a wrong password or a query operator', async () => {
    await signUp('a@example.com');
    await request(app).post('/api/authenticate').send({ email: 'a@example.com', password: 'nope-nope' }).expect(401);
    await request(app).post('/api/authenticate').send({ email: { $ne: null }, password: 'password123' }).expect(400);
});

test('profile needs a valid token', async () => {
    const token = await signUp('p@example.com', 'Priya');
    await request(app).get('/api/userProfile').expect(401);
    await request(app).get('/api/userProfile').set('Authorization', 'Bearer not-a-token').expect(401);
    const res = await request(app).get('/api/userProfile').set('Authorization', `Bearer ${token}`).expect(200);
    assert.equal(res.body.user.fullName, 'Priya');
});

test('notes: only signed-in owners can create, edit and delete', async () => {
    const owner = await signUp('owner@example.com', 'Owner');
    const other = await signUp('other@example.com', 'Other');

    await request(app).post('/api/notes').send({ title: 'DBMS', author: 'Navathe', price: 100 }).expect(401);

    const created = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${owner}`)
        .send({ title: 'DBMS', author: 'Navathe', price: 100, uploaderEmail: 'spoof@example.com' })
        .expect(201);
    const id = created.body._id;
    assert.equal(created.body.uploaderEmail, 'owner@example.com');
    assert.equal(created.body.uploaderName, 'Owner');

    const list = await request(app).get('/api/notes').expect(200);
    assert.equal(list.body.length, 1);

    const mineOther = await request(app).get('/api/notes/mine').set('Authorization', `Bearer ${other}`).expect(200);
    assert.equal(mineOther.body.length, 0);

    await request(app).put(`/api/notes/${id}`).set('Authorization', `Bearer ${other}`).send({ title: 'Hacked', author: 'x' }).expect(403);
    await request(app).delete(`/api/notes/${id}`).set('Authorization', `Bearer ${other}`).expect(403);

    const updated = await request(app)
        .put(`/api/notes/${id}`)
        .set('Authorization', `Bearer ${owner}`)
        .send({ title: 'DBMS 7th edition', author: 'Navathe', price: 0 })
        .expect(200);
    assert.equal(updated.body.title, 'DBMS 7th edition');
    assert.equal(updated.body.price, 0);

    await request(app).delete(`/api/notes/${id}`).set('Authorization', `Bearer ${owner}`).expect(200);
    await request(app).get(`/api/notes/${id}`).expect(404);
    await request(app).get('/api/notes/not-an-id').expect(400);
});

test('notes reject a negative price', async () => {
    const token = await signUp('n@example.com');
    const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'OS', author: 'Galvin', price: -5 })
        .expect(422);
    assert.deepEqual(res.body, ['Price can\'t be negative']);
});

test('notes keep an optional subject and ignore a non-text one', async () => {
    const token = await signUp('s@example.com');
    const withSubject = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'DBMS notes', author: 'Navathe', price: 100, subject: '  DBMS ' })
        .expect(201);
    assert.equal(withSubject.body.subject, 'DBMS');

    const withoutSubject = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'OS notes', author: 'Galvin', subject: { $gt: '' } })
        .expect(201);
    assert.equal(withoutSubject.body.subject, '');
});

test('feedback is validated and saved', async () => {
    await request(app).post('/api/feedbacks').send({ name: 'A' }).expect(422);
    await request(app)
        .post('/api/feedbacks')
        .send({ name: 'A', email: 'a@example.com', message: 'Great site' })
        .expect(201);
});

test('stats count students and notes', async () => {
    const token = await signUp('s@example.com');
    await request(app).post('/api/notes').set('Authorization', `Bearer ${token}`).send({ title: 'T', author: 'A' }).expect(201);
    const res = await request(app).get('/api/stats').expect(200);
    assert.deepEqual(res.body, { students: 1, notes: 1 });
});

test('health check and unknown routes', async () => {
    await request(app).get('/api/health').expect(200);
    await request(app).get('/api/nothing-here').expect(404);
});
