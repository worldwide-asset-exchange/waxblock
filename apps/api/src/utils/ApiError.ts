class ApiError extends Error {
    constructor(readonly statusCode: number, message: string, readonly isOperational = true, stack = '') {
      super(message);
      if (stack) {
        this.stack = stack;
      } else {
        Error.captureStackTrace(this, this.constructor);
      }
    }
  }
  
  export default ApiError;
