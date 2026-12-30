import mongoose from 'mongoose';
import os from 'os';

let cachedConnection: typeof mongoose | null = null;
let connectionPromise: Promise<typeof mongoose> | null = null;
let listenersBound = false;

export async function connectDB(): Promise<typeof mongoose> {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  if (!listenersBound) {
    listenersBound = true;
    mongoose.connection.on('disconnected', () => {
      cachedConnection = null;
      connectionPromise = null;
      console.warn('⚠️ [DB] MongoDB disconnected — will reconnect automatically on next query.');
    });
    mongoose.connection.on('error', (err) => {
      console.error('❌ [DB] MongoDB runtime error:', err?.message || err);
    });
  }

  if (!connectionPromise) {
    let mongoUri = process.env.MONGODB_URI;
    if (!mongoUri && process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('mongodb')) {
      mongoUri = process.env.DATABASE_URL;
    }

    if (!mongoUri) {
      if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
        throw new Error(
          'Missing MONGODB_URI environment variable in production. Please configure MONGODB_URI in your server environment variables.'
        );
      }
      mongoUri = 'mongodb://127.0.0.1:27017/clinic-dr-amr';
    }

    // Mask password in logs
    const maskedUri = mongoUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
    console.log(`🔌 [DB] Connecting to MongoDB at: ${maskedUri}`);

    connectionPromise = mongoose
      .connect(mongoUri, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        heartbeatFrequencyMS: 10000,
        maxPoolSize: 10,
        minPoolSize: 1,
        maxIdleTimeMS: 30000,
        // @ts-ignore
        runtimeAdapters: { os },
      })
      .then((m) => {
        cachedConnection = m;
        connectionPromise = null;
        console.log('🍃 [DB] MongoDB Connected successfully');
        return m;
      })
      .catch((err) => {
        cachedConnection = null;
        connectionPromise = null;
        console.error('❌ [DB] MongoDB Connection Error:', err?.message || err);
        throw err;
      });
  }

  return connectionPromise;
}

export default connectDB;
