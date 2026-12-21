import {mockApi,seedBrowserSession} from './mockApi.js';
export const guard = page => page.locator('dialog[aria-labelledby="admin-privacy-title"]');
export async function setup(page, { configured = true, locked = false, authenticated = true } = {}) {
  const state = { configured, locked, pin: '012345', failed: false, requests: [], challenge: 'a'.repeat(64) };
  const attach = async target => {
    await mockApi(target); await seedBrowserSession(target, authenticated ? 'admin' : 'guest');
    await target.route('**/api/auth/admin-privacy/**', route => {
      const request = route.request(), path = new URL(request.url()).pathname.split('/').slice(-2).join('/'), body = request.postDataJSON();
      state.requests.push({ path, body });
      const reply = data => route.fulfill({ json: { success: true, data } });
      const reject = (message, status = 400, code = 'VALIDATION_ERROR') => route.fulfill({ status, json: { success: false, message, error: { code } } });
      if (path.endsWith('/status')) return state.failed ? route.fulfill({ status: 503, json: { success: false } }) : reply({ configured: state.configured, locked: state.locked });
      if (path.endsWith('/lock')) { state.locked = true; return reply({ locked: true }); }
      if (path.endsWith('/unlock')) {
        if (body.pin !== state.pin) return reject('Incorrect privacy PIN.');
        state.locked = false; return reply({ configured: true, locked: false });
      }
      if (path.endsWith('/pin')) {
        if (body.password !== 'Password123!') return reject('The administrator password is incorrect.', 401, 'INVALID_CREDENTIALS');
        if (state.configured && body.currentPin !== state.pin) return reject('Incorrect privacy PIN.');
        state.configured = true; state.pin = body.newPin; state.locked = false; return reply({ configured: true, locked: false });
      }
      if (path.endsWith('/request')) {
        if (body.password !== 'Password123!') return reject('The administrator password is incorrect.', 401, 'INVALID_CREDENTIALS');
        return reply({ challengeToken: state.challenge, maskedPhone: '••••••3211', expiresAt: new Date(Date.now() + 300000).toISOString() });
      }
      if (body.otp !== '123456') return reject('Invalid or expired PIN reset OTP.');
      state.pin = body.newPin; state.configured = true; state.locked = path.startsWith('recovery/');
      return reply({ configured: true, locked: state.locked });
    });
  };
  await attach(page); return { state, attach };
}
export const unlock = async (page, pin = '012345') => {
  await guard(page).getByLabel('Privacy PIN', { exact: true }).fill(pin);
};
