import { bannerVideoMime, BANNER_VIDEO_MAX_BYTES } from '../../../shared/bannerMedia.js';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { HTTP_STATUS } from '../constants/httpStatusCodes.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { getProductImageMimeType } from '../../../shared/productImageTypes.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const PROHIBITED_EXTENSIONS = [
  'exe', 'js', 'php', 'html', 'htm', 'sh', 'bat', 'cmd', 'vbs', 'scr', 'cpl', 'jar', 'msi', 'dll', 'bin'
];

const ALLOWED_MIME_TYPES = {
  'order-document': ['application/pdf','image/jpeg','image/jpg','image/png','image/webp'],
  kyc: ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'],
  product: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'],
  banner: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'video/mp4', 'video/webm', 'video/quicktime'],
  cms: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'],
  general: ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'],
};

/**
 * Validates filename extension against prohibited executable file formats.
 * @param {string} filename
 * @returns {boolean}
 */
export const isProhibitedExtension = (filename) => {
  if (!filename) return false;
  const ext = filename.split('.').pop().toLowerCase();
  return PROHIBITED_EXTENSIONS.includes(ext);
};

/**
 * Checks if filename contains path traversal patterns.
 * @param {string} filename
 * @returns {boolean}
 */
export const hasPathTraversal = (filename) => {
  if (!filename) return false;
  return filename.includes('..') || filename.includes('/') || filename.includes('\\');
};

/**
 * Creates a Multer upload middleware configured for memory storage and file validation.
 * 
 * @param {string} fieldName - Form field name (default 'file')
 * @param {string} category - Upload category ('kyc', 'product', 'cms', 'general')
 */
const createUpload = (fields, category, multiple = false) => {
  const allowedMimes = ALLOWED_MIME_TYPES[category] || ALLOWED_MIME_TYPES.general;

  const storage = multer.memoryStorage();

  const upload = multer({
    storage,
    limits: {
      fileSize: category === 'banner' ? BANNER_VIDEO_MAX_BYTES : MAX_FILE_SIZE,
      ...(category === 'order-document' ? {files:1,fields:1,fieldSize:16*1024} : {}),
      ...(multiple ? { files: fields.length, fields: 1, fieldSize: 32 * 1024 } : {}),
    },
    fileFilter: (req, file, cb) => {
      if (!file) {
        return cb(new AppError('No file uploaded.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR), false);
      }

      // Check path traversal
      if (hasPathTraversal(file.originalname)) {
        return cb(
          new AppError(
            'Path traversal sequences in filename are strictly prohibited.',
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
          ),
          false
        );
      }

      // Check prohibited extension
      if (isProhibitedExtension(file.originalname)) {
        return cb(
          new AppError(
            'Executable or script files are strictly prohibited.',
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
          ),
          false
        );
      }


      // Check allowed MIME type
      const mimetype = (category === 'banner' && bannerVideoMime(file.originalname, file.mimetype)) || ((file.mimetype || '').toLowerCase() !== 'application/pdf'
        ? getProductImageMimeType(file.originalname, file.mimetype)
        : (file.mimetype || '').toLowerCase());
      if (!allowedMimes.includes(mimetype)) {
        return cb(
          new AppError(
            `Invalid file format '${mimetype}' for ${category} upload. Allowed formats: ${allowedMimes.join(', ')}`,
            HTTP_STATUS.BAD_REQUEST,
            ERROR_CODES.VALIDATION_ERROR
          ),
          false
        );
      }

      // Storage needs the canonical image MIME type for compression and routing.
      file.mimetype = mimetype;
      cb(null, true);
    },
  });
  const middleware = multiple ? upload.fields(fields) : upload.single(fields);

  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return next(
              new AppError(
                category === 'banner' ? 'Banner media must be under 50 MB (images under 5 MB).' : 'File size exceeds the maximum limit of 5MB.',
                HTTP_STATUS.BAD_REQUEST,
                ERROR_CODES.VALIDATION_ERROR
              )
            );
          }
          return next(new AppError(`File upload error: ${err.message}`, HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR));
        }
        return next(err);
      }

      if (!multiple && !req.file) {
        return next(new AppError('Upload payload missing file.', HTTP_STATUS.BAD_REQUEST, ERROR_CODES.VALIDATION_ERROR));
      }

      next();
    });
  };
};

export const uploadSingle = (fieldName = 'file', category = 'general') => createUpload(fieldName, category);
export const uploadFields = (fields, category = 'general') => createUpload(fields, category, true);

export default uploadSingle;
