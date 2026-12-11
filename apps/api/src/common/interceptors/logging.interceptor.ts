import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { requestId?: string }>();
    const res = http.getResponse<Response>();

    const incomingRequestId = req.headers['x-request-id'];
    const requestId =
      typeof incomingRequestId === 'string' && incomingRequestId.trim().length > 0
        ? incomingRequestId.trim()
        : randomUUID();

    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const startTime = Date.now();
    const { method } = req;
    const url = req.originalUrl || req.url;

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - startTime;
          this.logger.log(
            `${method} ${url} ${res.statusCode} - ${durationMs}ms [reqId=${requestId}]`,
          );
        },
        error: (err: { status?: number }) => {
          const durationMs = Date.now() - startTime;
          const status = err?.status || res.statusCode || 500;
          this.logger.warn(
            `${method} ${url} ${status} - ${durationMs}ms [reqId=${requestId}]`,
          );
        },
      }),
    );
  }
}
