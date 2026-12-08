import { expect, test, jest } from '@jest/globals';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';

test.each([{ name: 'MongoServerSelectionError' }, { code: 'ENOTFOUND' }, { code: 'EAI_AGAIN' }])('database connection failure returns a readable 503 without infrastructure details: %p', kind => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() };
    errorHandler({ ...kind, message: 'getaddrinfo ENOTFOUND internal.mongodb.net' }, { method: 'POST', originalUrl: '/api/auth/admin/login' }, res, () => {});
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json.mock.calls[0][0]).toMatchObject({ success: false, message: 'The database is temporarily unavailable. Please try again shortly.', error: { code: 'DATABASE_ERROR' } });
    expect(JSON.stringify(res.json.mock.calls[0][0])).not.toContain('mongodb.net');
  } finally { log.mockRestore(); }
});
