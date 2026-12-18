const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_key_for_automated_verification_only_12345';
process.env.JWT_EXPIRES_IN = '1d';

const app = require('../src/app');
const { connectDB, supportsTransactions } = require('../src/config/db');
const User = require('../src/models/User');
const Event = require('../src/models/Event');
const Registration = require('../src/models/Registration');

let replSet;
let adminToken;
let user1Token;
let user2Token;

const futureIso = (daysAhead = 10) =>
  new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();

test.before(async () => {
  let uri = process.env.TEST_MONGO_URI;
  if (!uri) {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replSet.getUri();
  }
  await connectDB(uri);

  // Ensure indexes are built before concurrent tests run
  await Promise.all([User.init(), Event.init(), Registration.init()]);

  // Seed initial Admin directly via model (never via public registration)
  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin@test.com',
    password: 'AdminPassword123!',
    role: 'Admin',
  });
  assert.equal(admin.role, 'Admin');
});

test.after(async () => {
  if (process.env.TEST_MONGO_URI && mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});

test('Environment supports MongoDB transactions via replica set', () => {
  assert.equal(supportsTransactions(), true);
});

test('Scenario 1: A new user can register and log in, and cannot self-assign Admin role', async () => {
  // Attempt privilege escalation via public registration
  const escalationRes = await request(app).post('/api/auth/register').send({
    name: 'Mallory',
    email: 'mallory@test.com',
    password: 'Password123!',
    role: 'Admin',
  });
  assert.equal(escalationRes.status, 403);
  assert.equal(escalationRes.body.success, false);

  // Normal user 1 registration
  const regRes1 = await request(app).post('/api/auth/register').send({
    name: 'Alice User',
    email: 'ALICE@Test.com',
    password: 'Password123!',
  });
  assert.equal(regRes1.status, 201);
  assert.equal(regRes1.body.success, true);
  assert.equal(regRes1.body.data.user.email, 'alice@test.com');
  assert.equal(regRes1.body.data.user.role, 'User');
  assert.equal(regRes1.body.data.user.password, undefined);
  assert.ok(regRes1.body.data.token);

  // Normal user 2 registration
  const regRes2 = await request(app).post('/api/auth/register').send({
    name: 'Bob User',
    email: 'bob@test.com',
    password: 'Password123!',
  });
  assert.equal(regRes2.status, 201);
  user2Token = regRes2.body.data.token;

  // User login
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'alice@test.com',
    password: 'Password123!',
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.success, true);
  assert.ok(loginRes.body.data.token);
  user1Token = loginRes.body.data.token;

  // Admin login
  const adminLogin = await request(app).post('/api/auth/login').send({
    email: 'admin@test.com',
    password: 'AdminPassword123!',
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.body.data.user.role, 'Admin');
  adminToken = adminLogin.body.data.token;

  // Wrong password returns generic 401
  const badLogin = await request(app).post('/api/auth/login').send({
    email: 'alice@test.com',
    password: 'WrongPassword!',
  });
  assert.equal(badLogin.status, 401);
});

test('Scenario 2 & 3: Normal user cannot create/edit/delete events; Admin can create event with server-derived availableSeats', async () => {
  const userCreateRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${user1Token}`)
    .send({
      eventName: 'Unauthorized Event',
      description: 'Should fail',
      eventDate: futureIso(5),
      totalSeats: 10,
    });
  assert.equal(userCreateRes.status, 403);

  const adminCreateRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Cloud Architecture Summit',
      description: 'Deep dive into distributed systems and MongoDB transactions.',
      eventDate: futureIso(10),
      totalSeats: 5,
      availableSeats: 999, // Should be ignored by server
    });
  assert.equal(adminCreateRes.status, 201);
  const event = adminCreateRes.body.data.event;
  assert.equal(event.totalSeats, 5);
  assert.equal(event.availableSeats, 5);

  // User cannot edit or delete
  const userEditRes = await request(app)
    .put(`/api/events/${event._id}`)
    .set('Authorization', `Bearer ${user1Token}`)
    .send({
      eventName: 'Hacked',
      description: 'Hacked',
      eventDate: futureIso(10),
      totalSeats: 5,
    });
  assert.equal(userEditRes.status, 403);

  const userDeleteRes = await request(app)
    .delete(`/api/events/${event._id}`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(userDeleteRes.status, 403);

  // User cannot view admin event registrations
  const userRegsRes = await request(app)
    .get(`/api/events/${event._id}/registrations`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(userRegsRes.status, 403);
});

test('Scenarios 4-9 & 12-13: Booking, seat decrement, duplicate prevention, cancel & exact restoration, reactivation, cross-user cancel protection, capacity bounds', async () => {
  const createRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Node.js Concurrency Workshop',
      description: 'Hands-on workshop',
      eventDate: futureIso(7),
      totalSeats: 2,
    });
  assert.equal(createRes.status, 201);
  const eventId = createRes.body.data.event._id;

  // Scenario 4 & 5: User 1 books -> availableSeats decreases 2 -> 1
  const book1 = await request(app)
    .post(`/api/events/${eventId}/register`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(book1.status, 201);
  assert.equal(book1.body.data.event.availableSeats, 1);
  const reg1Id = book1.body.data.registration._id;

  // Scenario 6: Same user cannot book twice while Confirmed
  const dupBook = await request(app)
    .post(`/api/events/${eventId}/register`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(dupBook.status, 409);

  // Scenario 12: User 2 cannot cancel User 1's registration
  const otherCancel = await request(app)
    .delete(`/api/registrations/${reg1Id}`)
    .set('Authorization', `Bearer ${user2Token}`);
  assert.equal(otherCancel.status, 403);

  // User 2 books second seat -> availableSeats 1 -> 0
  const book2 = await request(app)
    .post(`/api/events/${eventId}/register`)
    .set('Authorization', `Bearer ${user2Token}`);
  assert.equal(book2.status, 201);
  assert.equal(book2.body.data.event.availableSeats, 0);

  // Scenario 13: Admin cannot reduce totalSeats below confirmed registrations (2)
  const badCapacityRes = await request(app)
    .put(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Node.js Concurrency Workshop',
      description: 'Hands-on workshop',
      eventDate: futureIso(7),
      totalSeats: 1,
    });
  assert.equal(badCapacityRes.status, 400);

  // Admin cannot delete event with confirmed registrations
  const badDeleteRes = await request(app)
    .delete(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(badDeleteRes.status, 409);

  // Scenario 7: User 1 cancels -> availableSeats increases 0 -> 1
  const cancel1 = await request(app)
    .delete(`/api/registrations/${reg1Id}`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(cancel1.status, 200);
  assert.equal(cancel1.body.data.registration.status, 'Cancelled');
  assert.equal(cancel1.body.data.event.availableSeats, 1);

  // Scenario 8: Repeated cancellation does not restore seats again
  const repeatCancel = await request(app)
    .delete(`/api/registrations/${reg1Id}`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(repeatCancel.status, 409);

  const eventCheck = await Event.findById(eventId);
  assert.equal(eventCheck.availableSeats, 1);

  // Scenario 9: Cancelled user can register again and reactivates same document
  const rebook = await request(app)
    .post(`/api/events/${eventId}/register`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(rebook.status, 201);
  assert.equal(rebook.body.data.registration._id, reg1Id);
  assert.equal(rebook.body.data.registration.status, 'Confirmed');
  assert.equal(rebook.body.data.event.availableSeats, 0);

  const docCount = await Registration.countDocuments({ eventId });
  assert.equal(docCount, 2);

  // Admin view registrations
  const adminRegs = await request(app)
    .get(`/api/events/${eventId}/registrations`)
    .set('Authorization', `Bearer ${adminToken}`);
  assert.equal(adminRegs.status, 200);
  assert.equal(adminRegs.body.data.confirmedCount, 2);
  assert.equal(adminRegs.body.data.remainingSeats, 0);
});

test('Scenario 10 & 11: Booking fails when seats=0 and concurrent requests for final seat allow exactly ONE winner', async () => {
  // Create event with 1 seat
  const createRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Final Seat Race Test',
      description: 'Concurrency stress test',
      eventDate: futureIso(12),
      totalSeats: 1,
    });
  assert.equal(createRes.status, 201);
  const eventId = createRes.body.data.event._id;

  // Create 6 distinct users
  const userTokens = [];
  for (let i = 1; i <= 6; i += 1) {
    const res = await request(app).post('/api/auth/register').send({
      name: `Racer ${i}`,
      email: `racer${i}@test.com`,
      password: 'Password123!',
    });
    assert.equal(res.status, 201);
    userTokens.push(res.body.data.token);
  }

  // Fire 6 simultaneous requests for the single remaining seat
  const results = await Promise.all(
    userTokens.map((token) =>
      request(app)
        .post(`/api/events/${eventId}/register`)
        .set('Authorization', `Bearer ${token}`)
    )
  );

  const successes = results.filter((r) => r.status === 201);
  const conflicts = results.filter((r) => r.status === 409);

  assert.equal(successes.length, 1, `Expected 1 success, got ${successes.length}`);
  assert.equal(conflicts.length, 5, `Expected 5 conflicts, got ${conflicts.length}`);

  const finalEvent = await Event.findById(eventId);
  assert.equal(finalEvent.availableSeats, 0);

  const confirmedCount = await Registration.countDocuments({
    eventId,
    status: 'Confirmed',
  });
  assert.equal(confirmedCount, 1);

  // Scenario 10: Subsequent booking when seats are 0 fails cleanly
  const zeroSeatAttempt = await request(app)
    .post(`/api/events/${eventId}/register`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(zeroSeatAttempt.status, 409);
});

test('Scenario 14: Invalid IDs, past dates, and malformed inputs return controlled 400 errors; search works', async () => {
  const invalidIdRes = await request(app)
    .post('/api/events/not-a-valid-objectid/register')
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(invalidIdRes.status, 400);
  assert.equal(invalidIdRes.body.success, false);

  const missingEventId = new mongoose.Types.ObjectId().toString();
  const missingRes = await request(app)
    .post(`/api/events/${missingEventId}/register`)
    .set('Authorization', `Bearer ${user1Token}`);
  assert.equal(missingRes.status, 404);

  const pastDateRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Past Event',
      description: 'Should be rejected',
      eventDate: new Date(Date.now() - 86400000).toISOString(),
      totalSeats: 10,
    });
  assert.equal(pastDateRes.status, 400);

  const badSeatsRes = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      eventName: 'Zero Seat Event',
      description: 'Should be rejected',
      eventDate: futureIso(5),
      totalSeats: 0,
    });
  assert.equal(badSeatsRes.status, 400);

  // Search query
  const searchRes = await request(app).get('/api/events?search=Cloud');
  assert.equal(searchRes.status, 200);
  assert.ok(searchRes.body.data.events.some((e) => e.eventName.includes('Cloud')));
});
