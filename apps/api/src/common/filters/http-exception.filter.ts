import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiErrorResponse } from '@pivexa/api-contracts';
import { PivexaRequest } from '../types/request-context.type';

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<PivexaRequest>();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred.';
    let details: Array<{ field?: string; message: string }> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        if (typeof record.code === 'string') {
          code = record.code;
        } else {
          code = HttpStatus[status] || 'HTTP_ERROR';
        }
        if (Array.isArray(record.message)) {
          message = 'Validation failed';
          details = record.message.map((m) => ({ message: String(m) }));
        } else if (typeof record.message === 'string') {
          message = record.message;
        }
      }
    } else {
      this.logger.error(
        `Unhandled error [${request.requestId || 'no-req-id'}] ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        requestId: request.requestId || 'unknown',
        timestamp: new Date().toISOString(),
      },
    };

    response.status(status).json(payload);
  }
}
