import mongoose from 'mongoose';
import { env } from './env';
import { logger } from '../common/utils/logger';

mongoose.set('strictQuery', true);

export async function connectDB() {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  await mongoose.connect(env.DB_URI, { serverSelectionTimeoutMS: 15_000, autoIndex: true });
  logger.info({ db: mongoose.connection.name, host: mongoose.connection.host }, 'MongoDB connected');
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
