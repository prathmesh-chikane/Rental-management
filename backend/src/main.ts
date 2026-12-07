import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  // API Prefix
  app.setGlobalPrefix('trishul');

  // CORS (supports comma-separated FRONTEND_URL, strips trailing slash, allows localhost & vercel.app)
  const rawOrigins = configService.get<string>('FRONTEND_URL') || '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/+$/, '');
      if (
        allowedOrigins.includes(cleanOrigin) ||
        cleanOrigin.startsWith('http://localhost:') ||
        cleanOrigin.endsWith('.vercel.app')
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`), false);
    },
    credentials: true,
  });

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );

  const port = Number(configService.get<string>('PORT')) || 3001;

  await app.listen(port, '0.0.0.0');    //render deployment

  console.log(`Backend running: http://localhost:${port}`);
  console.log(`API URL: http://localhost:${port}/trishul/`);
}

void bootstrap().catch((error: unknown) => {
  console.error('Backend failed to start', error);
  process.exitCode = 1;
});