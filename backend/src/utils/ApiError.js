export class ApiError extends Error {
  constructor(statusCode, message, errors = [], details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
