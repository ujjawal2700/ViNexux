import { expect, jest, test } from '@jest/globals';
import { emailService } from '../../backend/src/services/email/email.service.js';

test('dealer welcome email uses the configured email transport and explains approved access without credentials', async () => {
  const send = jest.spyOn(emailService, 'sendEmail').mockResolvedValue({ success: true, messageId: 'welcome-test' });
  try {
    await expect(emailService.sendDealerApprovedEmail({ email: 'dealer@example.test', companyName: 'Dealer Firm' })).resolves.toMatchObject({ success: true });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'dealer@example.test', subject: expect.stringContaining('approved'), text: expect.stringContaining('Hello Dealer Firm') }));
    const text = send.mock.calls[0][0].text;
    expect(text).toContain('Welcome aboard'); expect(text).toContain('dealer pricing'); expect(text).not.toMatch(/password|OTP|aadhaar/i);
  } finally { send.mockRestore(); }
});
