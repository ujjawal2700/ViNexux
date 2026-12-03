import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import express from '../../backend/node_modules/express/index.js';
import supertest from 'supertest';
import { Enquiry } from '../../backend/src/models/Enquiry.js';
import { fetchAllEnquiries } from '../../backend/src/controllers/enquiry.controller.js';
import { getEnquiriesQuerySchema } from '../../backend/src/validators/enquiry.validator.js';
import { validate } from '../../backend/src/middlewares/validate.js';
import { errorHandler } from '../../backend/src/middlewares/errorHandler.js';

const ownerId = '507f1f77bcf86cd799439011';
const newCustomerId = '507f1f77bcf86cd799439012';
const rows = [{ _id: '507f1f77bcf86cd799439013', userId: ownerId, enquiryNumber: 'ENQ-OWNER' }];
let request;

beforeEach(() => {
  const matching = filter => rows.filter(row => !filter.userId || row.userId === filter.userId);
  jest.spyOn(Enquiry, 'countDocuments').mockImplementation(async filter => matching(filter).length);
  jest.spyOn(Enquiry, 'find').mockImplementation(filter => {
    const chain = { populate: () => chain, sort: () => chain, skip: () => chain, limit: () => chain, lean: async () => matching(filter) };
    return chain;
  });
  const app = express();
  // Exercise the same validator, controller and service as the admin list route.
  app.get('/enquiries', validate(getEnquiriesQuerySchema), fetchAllEnquiries);
  app.use(errorHandler);
  request = supertest(app);
});
afterEach(() => jest.restoreAllMocks());

test('a new customer has no history even when another customer has enquiries', async () => {
  const response = await request.get('/enquiries').query({ userId: newCustomerId });
  expect(response.status).toBe(200);
  expect(response.body.data.enquiries).toEqual([]);
  expect(response.body.data.pagination.totalItems).toBe(0);
  expect(Enquiry.find).toHaveBeenCalledWith({ userId: newCustomerId });
  expect(Enquiry.countDocuments).toHaveBeenCalledWith({ userId: newCustomerId });
});

test('customer history is restricted to its owner while the main list remains unfiltered', async () => {
  const response = await request.get('/enquiries').query({ userId: ownerId });
  expect(response.status).toBe(200);
  expect(response.body.data.enquiries).toEqual(rows);
  expect(Enquiry.find).toHaveBeenCalledWith({ userId: ownerId });
  expect((await request.get('/enquiries')).body.data.enquiries).toEqual(rows);
  expect(Enquiry.find).toHaveBeenLastCalledWith({});
});

test.each(['', 'invalid-id', 'undefined'])('invalid userId %j is rejected rather than returning every enquiry', async userId => {
  expect((await request.get('/enquiries').query({ userId })).status).toBe(400);
  expect(Enquiry.find).not.toHaveBeenCalled();
});
