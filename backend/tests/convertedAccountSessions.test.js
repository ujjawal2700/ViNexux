import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import '../src/models/AccessRole.js';
import { convertAccountRole } from '../src/services/adminAccount.service.js';
import { listSessions } from '../src/services/session.service.js';

// A converted account must be listed under its new role, including sessions
// that began before the conversion.
const dbName = `vinexus_converted_sessions_test_${Date.now()}`;
let connected = false;
try {
  await mongoose.connect('mongodb://127.0.0.1:27019/?replicaSet=vinexusAccessTest', { dbName }); connected = true;
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const actor = new mongoose.Types.ObjectId();
  const user = await User.create({ fullName: 'Converted Person', email: 'converted@example.test', phone: '9876543210', role: 'customer', status: 'active', accountStatus: 'active' });
  const other = await User.create({ fullName: 'Other Customer', email: 'other@example.test', phone: '9876543211', role: 'customer', status: 'active', accountStatus: 'active' });
  for (const account of [user, other]) await Session.create({ userId: account._id, userType: 'customer', sessionId: randomUUID(), expiresAt: new Date(Date.now() + 3600000) });
  const listed = async userType => (await listSessions({ userType })).sessions.map(row => row.userId.fullName).sort();
  assert.deepEqual(await listed('customer'), ['Converted Person', 'Other Customer']);
  for (const [from, to] of [['customer', 'installer'], ['installer', 'dealer'], ['dealer', 'customer']]) {
    await convertAccountRole(user._id, from, to, actor);
    assert.ok((await listed(to)).includes('Converted Person'), `${to} filter finds the converted account`);
    assert.ok(!(await listed(from)).includes('Converted Person'), `${from} filter no longer lists it`);
    const [session] = (await listSessions({ userId: user._id })).sessions;
    assert.equal(session.userId.role, to); assert.equal(session.userType, to); assert.equal(session.isActive, false);
  }
  assert.ok((await listed('customer')).includes('Other Customer'));
  console.log('Converted account sessions: passed');
} finally {
  if (connected) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
