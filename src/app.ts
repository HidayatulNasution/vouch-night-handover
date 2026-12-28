import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { performance } from 'node:perf_hooks';
import { generateHandover, type Handover } from './handover.js';
import { handoverRequestSchema } from './schemas.js';
import { logHandover, type HandoverLog, type LogHandover } from './logging.js';

interface AppOptions {
  clientDirectory?: string;
  generate?: (input: unknown) => Handover | Promise<Handover>;
  log?: LogHandover;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const generate = options.generate ?? generateHandover;
  const log = options.log ?? logHandover;

  app.use((_request, response, next) => {
    response.locals.startedAt = performance.now();
    next();
  });
  app.use(express.json());

  function logRequest(request: Request, response: Response, event: string, details: Partial<HandoverLog> = {}) {
    const body = request.body as { hotel?: { id?: unknown }; morningDate?: unknown } | undefined;
    log({
      event,
      hotelId: typeof body?.hotel?.id === 'string' ? body.hotel.id : null,
      morningDate: typeof body?.morningDate === 'string' ? body.morningDate : null,
      durationMs: Math.round((performance.now() - response.locals.startedAt) * 100) / 100,
      itemCount: null,
      warningCount: null,
      ...details
    });
  }

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.post('/handover', async (request, response) => {
    const parsed = handoverRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map(issue => ({
        path: issue.path.join('.'),
        message: issue.message
      }));
      logRequest(request, response, 'handover.invalid_request', {
        failureReason: 'Request validation failed',
        validationFields: issues.map(issue => issue.path)
      });
      response.status(400).json({ error: 'invalid_request', issues });
      return;
    }

    try {
      const handover = await generate(parsed.data);
      logRequest(request, response, 'handover.generated', {
        itemCount: handover.items.length,
        warningCount: handover.warnings.length
      });
      response.json(handover);
    } catch (error) {
      logRequest(request, response, 'handover.generation_failed', {
        failureReason: error instanceof Error ? error.message : 'Unknown generation failure'
      });
      response.status(500).json({ error: 'generation_failed' });
    }
  });

  if (options.clientDirectory) {
    app.use(express.static(options.clientDirectory));
  }

  const handleError: ErrorRequestHandler = (error, request, response, next) => {
    if (response.headersSent) { next(error); return; }
    const status = typeof error?.status === 'number' && error.status >= 400 && error.status < 500
      ? error.status : 500;
    const malformed = error?.type === 'entity.parse.failed';
    if (request.method === 'POST' && /^\/handover\/?$/.test(request.path)) {
      logRequest(request, response, status < 500 ? 'handover.invalid_request' : 'handover.request_failed', {
        failureReason: malformed ? 'Malformed JSON' : status < 500 ? 'Request body rejected' : 'Request processing failed'
      });
    }
    response.status(status).json({ error: malformed ? 'invalid_json' : status < 500 ? 'invalid_request' : 'internal_error' });
  };
  app.use(handleError);

  return app;
}
