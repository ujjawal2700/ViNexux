import { OtpProvider } from './OtpProvider.js';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { HTTP_STATUS } from '../../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../../constants/errorCodes.js';
import { formatWithCountryCode } from '../../utils/phone.util.js';
import { BRAND_NAME } from '../../../../shared/brandName.js';

/**
 * SMSIndiaHub OTP Provider implementation for Indian transactional SMS.
 *
 * Uses APIKey authentication; no separate API secret is required.
 * API reference: https://www.smsindiahub.in/api/india/
 */
export class SmsIndiaHubOtpProvider extends OtpProvider {
  async sendOtp({ identifier, otp, purpose }) {
    if (!config.smsApiKey) {
      throw new AppError(
        'SMS provider configuration error: API key is missing.',
        HTTP_STATUS.BAD_GATEWAY,
        ERROR_CODES.INTERNAL_ERROR
      );
    }

    const mobile = formatWithCountryCode(identifier);
    const baseUrl = config.smsBaseUrl || 'https://cloud.smsindiahub.in/api/mt/SendSMS';
    // Match the DLT-approved "App Login" template exactly; only its three ##var##
    // parts may change. It belongs to sender ID BGADPL, SMS_TEMPLATE_ID and SMS_PE_ID.
    const message = `Welcome to ${BRAND_NAME} Store, powered by ${BRAND_NAME}. Your OTP for registration ${otp}. This OTP is valid for 10 minutes. Please do not share it with anyone.BGADPL`;

    const params = new URLSearchParams({
      APIKey: config.smsApiKey,
      number: mobile,
      senderid: config.smsSenderId || 'BGADPL',
      text: message,
      channel: 'Trans',
      DCS: '0',
      flashsms: '0',
    });
    if (config.smsTemplateId) params.set('DLTTemplateId', config.smsTemplateId);
    if (config.smsRouteId) params.set('route', config.smsRouteId);
    if (config.smsPeId) params.set('PEId', config.smsPeId);

    let stage = 'endpoint';
    try {
      const url = new URL(baseUrl);
      for (const [key, value] of params) url.searchParams.set(key, value);
      stage = 'connection';
      const response = await fetch(url.toString(), { method: 'GET' });

      stage = 'http-status';
      if (!response.ok) {
        console.error('[SMSIndiaHub] Gateway HTTP failure:', response.status);
        throw new Error(`SMSIndiaHub API error with HTTP status ${response.status}`);
      }

      stage = 'response-json';
      const data = await response.json();
      stage = 'provider-status';
      if (data?.ErrorCode !== '000') {
        // Log only the provider code, never raw responses, credentials or OTPs.
        const code = String(data?.ErrorCode ?? '');
        console.error('[SMSIndiaHub] Gateway rejected request. ErrorCode:', /^\d{1,8}$/.test(code) ? code : 'unknown');
        throw new Error('SMSIndiaHub rejected the SMS request.');
      }
      stage = 'message-id';
      const messageId = data.MessageData?.[0]?.MessageId || data.JobId;
      if (!messageId) throw new Error('SMSIndiaHub did not return a message ID.');

      return {
        success: true,
        provider: 'smsindiahub',
        messageId,
      };
    } catch (err) {
      // Never log raw errors: fetch URLs and response bodies may contain secrets.
      const safeNetworkCodes = new Set([
        'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
        'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT',
        'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET', 'CERT_HAS_EXPIRED',
        'DEPTH_ZERO_SELF_SIGNED_CERT', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'ERR_TLS_CERT_ALTNAME_INVALID',
      ]);
      const code = err?.cause?.code || err?.code;
      console.error('[SMSIndiaHub] Dispatch failure:', {
        stage,
        ...(safeNetworkCodes.has(code) ? { networkCode: code } : {}),
      });
      throw new AppError(
        'Failed to deliver OTP SMS via SMSIndiaHub. Please try again later.',
        HTTP_STATUS.BAD_GATEWAY,
        ERROR_CODES.INTERNAL_ERROR
      );
    }
  }
}

export default SmsIndiaHubOtpProvider;
