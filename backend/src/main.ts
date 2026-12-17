// ही Backend (NestJS) मधील सहाय्यक/कॉन्फिगरेशन फाइल आहे.
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { json, urlencoded } from 'express';

async function bootstrap() {
  // आपण स्वतः body limit सेट करतो, म्हणून default bodyParser बंद
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // बदल: 10mb -> 50mb (base64 photos मोठे असतात: main photo + floor plan + 5 room photos)
  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));

  const configService = app.get(ConfigService);

  // API Prefix
  app.setGlobalPrefix('trishul');

  // CORS (supports comma-separated FRONTEND_URL, strips trailing slash, allows localhost, 127.0.0.1 & vercel.app)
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
        cleanOrigin.startsWith('http://127.0.0.1:') || // बदल: 127.0.0.1 allow
        cleanOrigin.endsWith('.vercel.app')
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`), false);
    },
    credentials: true,
  });

  // Validation
  // whitelist: true असल्यामुळे DTO मध्ये declare नसलेले fields (उदा. image, roomImages) काढून टाकले जातात.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );

  const port = Number(configService.get<string>('PORT')) || 3001;

  await app.listen(port, '0.0.0.0'); // render deployment

  console.log(`Backend running: http://localhost:${port}`);
  console.log(`API URL: http://localhost:${port}/trishul/`);
}

void bootstrap().catch((error: unknown) => {
  console.error('Backend failed to start', error);
  process.exitCode = 1;
});