export interface ErrorBody {
  code: string;
  message: string;
  errors: { field?: string; message: string }[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly errors: ErrorBody['errors'] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const unauthorized = (message = 'Authentication required') => new ApiError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Not allowed') => new ApiError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Not found') => new ApiError(404, 'NOT_FOUND', message);
export const badRequest = (message: string, errors: ErrorBody['errors'] = []) =>
  new ApiError(400, 'BAD_REQUEST', message, errors);
