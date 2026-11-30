import { env } from './config/env';
import { connectDB, disconnectDB } from './config/db';
import { logger } from './common/utils/logger';
import { createApp } from './app';

async function main() {
  await connectDB();
  const server = createApp().listen(env.PORT, () => logger.info(`API ready on http://localhost:${env.PORT}/api`));

  const shutdown = (signal: string) => {
    logger.info(`${signal} received, shutting down`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
