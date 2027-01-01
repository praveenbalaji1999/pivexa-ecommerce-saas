import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Response } from 'express';
import * as crypto from 'node:crypto';
import { PivexaRequest } from '../types/request-context.type';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: PivexaRequest, res: Response, next: NextFunction): void {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim().slice(0, 64)
        : `req_${crypto.randomUUID()}`;

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  }
}
