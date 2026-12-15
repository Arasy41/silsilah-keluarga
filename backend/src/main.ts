import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'http';
import { AppModule } from './app.module';

let cachedHandler: ((req: IncomingMessage, res: ServerResponse) => void) | null = null;

function buildCorsOrigin():
  | boolean
  | ((origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => void) {
  const raw = process.env.FRONTEND_URL?.trim();
  if (raw === '*') {
    return true;
  }

  const allowed = new Set<string>(['http://localhost:5173', 'http://127.0.0.1:5173']);
  if (raw) {
    for (const part of raw.split(',')) {
      const normalized = part.trim().replace(/\/+$/, '');
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }

  return (origin, callback) => {
    if (!origin) {
      callback(null, true);
      return;
    }
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (allowed.has(normalizedOrigin)) {
      callback(null, true);
    } else {
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    }
  };
}

export async function createConfiguredApp() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: buildCorsOrigin(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-share-token', 'x-owner-id'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );

  return app;
}

export async function getServerlessHandler() {
  if (cachedHandler) {
    return cachedHandler;
  }
  const app = await createConfiguredApp();
  await app.init();
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.get('/', (_req: unknown, res: { json: (body: unknown) => void }) => {
    res.json({ status: 'ok', service: 'SilsilahKu API' });
  });
  expressApp.get('/api', (_req: unknown, res: { json: (body: unknown) => void }) => {
    res.json({ status: 'ok', service: 'SilsilahKu API' });
  });
  cachedHandler = expressApp as (req: IncomingMessage, res: ServerResponse) => void;
  return cachedHandler;
}

async function bootstrap() {
  const app = await createConfiguredApp();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`SilsilahKu API running on http://localhost:${port}/api`);
}

if (require.main === module && !process.env.VERCEL) {
  bootstrap();
}
