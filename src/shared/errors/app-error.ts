export type ErrorCode = 'not-found' | 'invalid-data' | 'storage' | 'validation' | 'unknown';

/** An error with a message that is safe and useful to show to the person using the app. */
export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

export function toAppError(error: unknown, fallback = 'Something went wrong.'): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Error && error.name === 'QuotaExceededError') {
    return new AppError('storage', 'This browser is out of storage space.', { cause: error });
  }
  return new AppError('unknown', fallback, { cause: error });
}
