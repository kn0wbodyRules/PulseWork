import mongoose from 'mongoose'

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

const parserErrors = {
  'entity.parse.failed': new ApiError(400, 'INVALID_JSON', 'Send a valid JSON object.'),
  'entity.too.large': new ApiError(413, 'BODY_TOO_LARGE', 'The request body exceeds 16 KB.'),
  'encoding.unsupported': new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The request encoding is unsupported.'),
  'charset.unsupported': new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The request character set is unsupported.'),
  'request.aborted': new ApiError(400, 'INCOMPLETE_REQUEST', 'The request body was interrupted.'),
  'request.size.invalid': new ApiError(400, 'INVALID_REQUEST_SIZE', 'The request body length was invalid.'),
}

export const databaseUnavailable = () => new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.')

function publicError(error) {
  if (error instanceof ApiError) return error
  if (Object.hasOwn(parserErrors, error.type)) return parserErrors[error.type]
  if (error instanceof URIError) return new ApiError(400, 'INVALID_URL', 'The request URL is invalid.')
  if (error instanceof mongoose.Error.ValidationError) {
    return new ApiError(400, 'VALIDATION_ERROR', 'The record failed validation.')
  }
  if (error.code === 11000) return new ApiError(409, 'EMAIL_IN_USE', 'That email address is already in use.')
  if (error instanceof mongoose.Error.MongooseServerSelectionError ||
      error instanceof mongoose.mongo.MongoServerSelectionError ||
      error instanceof mongoose.mongo.MongoNetworkError ||
      error instanceof mongoose.mongo.MongoTopologyClosedError) {
    return databaseUnavailable()
  }
  console.error('Unhandled API error:', error.name)
  return new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.')
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)
  const { status, code, message, details } = publicError(error)
  res.status(status).json({ error: { code, message, details } })
}
