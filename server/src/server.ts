import dotenv from 'dotenv';
dotenv.config();

console.log('🚀 [INIT] Booting Clinic Management API Server...');
console.log('⚙️ [CONFIG] NODE_ENV:', process.env.NODE_ENV || 'development');
console.log('⚙️ [CONFIG] PORT:', process.env.PORT || 4010);
console.log(
  '⚙️ [CONFIG] MONGODB_URI set:',
  Boolean(process.env.MONGODB_URI || process.env.DATABASE_URL)
);

// Catch any unhandled errors and print them immediately to stdout/stderr
process.on('uncaughtException', (err) => {
  console.error('💥 [FATAL] Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 [FATAL] Unhandled Rejection at:', promise, 'reason:', reason);
});

import http from 'http';
import app from './app';
import { connectDB } from './db/connection';
import { RealtimeService } from './realtime/socket.server';
import { ensureSeedData } from './scripts/seed';
import { DrugsService } from './services/drugs.service';
import { verifyServerLicense } from './security/license-verifier';
import { User } from './models';

const PORT = Number(process.env.PORT) || 4010;
const HOST = '0.0.0.0';

async function bootstrap() {
  try {
    if (!verifyServerLicense()) {
      console.error('❌ [FATAL] Unauthorized server execution. Machine license missing or invalid.');
      process.exit(1);
    }
    console.log('⏳ [DB] Connecting to MongoDB...');
    await connectDB();
    console.log('✅ [DB] MongoDB connection established successfully.');

    // على أول تشغيل فقط ننتظر التهيئة الأولية قبل فتح المنفذ؛ في كل التشغيلات التالية نفتح المنفذ فوراً ونُشغّل التزامن في الخلفية
    const hasSeededUsers = Boolean(await User.exists({}));
    if (!hasSeededUsers) {
      await ensureSeedData();
    }

    const httpServer = http.createServer(app);
    RealtimeService.initialize(httpServer);

    const server = httpServer.listen(PORT, HOST, () => {
      console.log(`🌐 [SERVER] Clinic Management Server running on http://${HOST}:${PORT}`);
      console.log(`📡 [API] Base URL: http://${HOST}:${PORT}/api/v1`);
      console.log(`📚 [DOCS] Swagger UI: http://${HOST}:${PORT}/api-docs`);
      console.log(`⚡ [REALTIME] WebSocket ready on http://${HOST}:${PORT}`);
      console.log(`❤️  [HEALTH] Health check: http://${HOST}:${PORT}/health`);

      setImmediate(async () => {
        try {
          if (hasSeededUsers) {
            await ensureSeedData();
          }
          await DrugsService.recalculateAllUsageCounts();
        } catch (err) {
          console.warn('⚠️ [INIT] Background startup sync warning:', err);
        }
      });
    });

    const shutdown = async (signal: string) => {
      console.log(`\n🛑 Received ${signal}. Shutting down gracefully...`);
      server.close(() => {
        console.log('👋 HTTP & WebSocket server closed.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (error) {
    console.error('❌ [FATAL] Error during startup:', error);
    process.exit(1);
  }
}

bootstrap();
