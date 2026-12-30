import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from '../../node_modules/supertest/index.js';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { config } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { OtpVerification } from '../src/models/OtpVerification.js';
import { Session } from '../src/models/Session.js';

// Phone-only store sign-in (STORE_LOGIN_OTP=false). Everything else must still need a code.
await mongoose.connect(config.mongodbUri);
const request = supertest(app);
const send = body => request.post('/api/auth/send-otp').send(body);
const required = config.storeLoginOtpRequired;
const people = await User.create([
  { fullName: 'Phone Customer', email: 'phone-customer@example.test', phone: '9876500001', role: 'customer', accountStatus: 'active', status: 'active' },
  { fullName: 'Phone Dealer', email: 'phone-dealer@example.test', phone: '9876500002', role: 'dealer', accountStatus: 'active', status: 'active' },
  { fullName: 'Phone Installer', email: 'phone-installer@example.test', phone: '9876500003', role: 'installer', accountStatus: 'active', status: 'active' },
  { fullName: 'Blocked', email: 'phone-blocked@example.test', phone: '9876500004', role: 'customer', accountStatus: 'blocked', status: 'blocked' },
  { fullName: 'Pending', email: 'phone-pending@example.test', phone: '9876500005', role: 'customer', accountStatus: 'pending', status: 'pending' },
  { fullName: 'Admin', email: 'phone-admin@example.test', phone: '9876500006', role: 'admin', accountStatus: 'active', status: 'active', passwordHash: await bcrypt.hash('Admin-password-1', 4) },
]);
try {
  assert.equal(required, true, 'store sign-in needs a code by default');
  config.storeLoginOtpRequired = false;
  for (const user of people.slice(0, 3)) {
    const { status, body } = await send({ identifier: user.phone });
    assert.equal(status, 200, `${user.role} signs in`);
    assert.equal(body.data.user.role, user.role);
    const me = await request.get('/api/auth/me').set('Authorization', `Bearer ${body.data.accessToken}`);
    assert.equal(me.body.data.user.phone, user.phone);
    assert.equal((await User.findById(user._id)).isPhoneVerified, false, 'An unproven number is not marked verified');
  }
  assert.equal(await OtpVerification.countDocuments(), 0, 'No code is created or sent');

  const conflict = await send({ identifier: '9876500001' });
  assert.equal(conflict.body.data.sessionConflict, true); assert.equal(conflict.body.data.accessToken, undefined);
  const forced = await request.post('/api/auth/force-login').send({ conflictTicket: conflict.body.data.conflictTicket });
  assert.ok(forced.body.data.accessToken);
  assert.equal(await Session.countDocuments({ userId: people[0]._id, isActive: true }), 1);

  assert.equal((await send({ identifier: '9876500099' })).status, 404, 'Unregistered number');
  assert.equal((await send({ identifier: '9876500004' })).status, 403, 'Blocked account');

  // Admin accounts never get in with a number, whichever page is claimed.
  assert.equal((await send({ identifier: '9876500006' })).status, 403);
  assert.equal((await send({ identifier: '9876500006', portal: 'customer' })).status, 403);
  assert.equal((await send({ identifier: '9876500006', portal: 'admin' })).status, 400);
  assert.equal((await send({ identifier: '9876500006', portal: 'admin', password: 'wrong-password' })).status, 401);
  const admin = await send({ identifier: '9876500006', portal: 'admin', password: 'Admin-password-1' });
  assert.equal(admin.status, 200); assert.equal(admin.body.data.accessToken, undefined, 'Admins still need the code');

  // Email sign-in, pending accounts, signup and password reset still need a code.
  for (const body of [{ identifier: 'phone-customer@example.test' }, { identifier: '9876500005' },
    { identifier: '9876500098', purpose: 'signup' }, { identifier: '9876500002', purpose: 'password-reset' }]) {
    const response = await send(body);
    assert.equal(response.status, 200); assert.equal(response.body.data.accessToken, undefined); assert.ok(response.body.data.expiresAt);
  }

  config.storeLoginOtpRequired = true;
  await Session.deleteMany({});
  const coded = await send({ identifier: '9876500002' });
  assert.equal(coded.status, 200); assert.equal(coded.body.data.accessToken, undefined, 'The switch restores codes');
  assert.equal(await Session.countDocuments(), 0);
  console.log('Store phone login integration passed.');
} finally { config.storeLoginOtpRequired = required; await mongoose.disconnect(); }
