// Keep test configuration independent of a developer's backend .env file.
if (process.env.NODE_ENV !== 'test') throw new Error('Test environment fixtures must never run outside tests.');
process.env.OTP_REQUEST_MAX = '30';
process.env.OTP_REQUEST_WINDOW_MINUTES = '10';
