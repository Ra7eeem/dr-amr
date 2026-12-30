import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import net from 'net';
import http from 'http';
import { app } from 'electron';
import { LicenseManager } from './license-manager';

const TOTAL_RAM_GB = os.totalmem() / (1024 * 1024 * 1024);
const IS_LOW_SPEC_PC = TOTAL_RAM_GB <= 4.5;

let supervisorLogBuffer: string[] = [];
let supervisorLogTimer: NodeJS.Timeout | null = null;

function flushSupervisorLog() {
  if (supervisorLogTimer) {
    clearTimeout(supervisorLogTimer);
    supervisorLogTimer = null;
  }
  if (supervisorLogBuffer.length === 0) return;
  const chunk = supervisorLogBuffer.join('');
  supervisorLogBuffer = [];
  try {
    const logPath = path.join(app.getPath('userData'), 'desktop.log');
    fs.promises.appendFile(logPath, chunk, 'utf8').catch(() => {});
  } catch {}
}

function supervisorLog(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  supervisorLogBuffer.push(line);
  if (supervisorLogBuffer.length >= 25) {
    flushSupervisorLog();
  } else if (!supervisorLogTimer) {
    supervisorLogTimer = setTimeout(flushSupervisorLog, 1500);
  }
  if (!app.isPackaged) {
    console.log(msg);
  }
}

export class ProcessSupervisor {
  private static children: ChildProcess[] = [];
  private static hasStopped = false;
  private static startedBackendServer = false;
  private static activeFrontendPort = 3010;
  private static lastProjectRoot: string | null = null;
  private static backendRestartAttempts = 0;
  private static backendRestartTimer: NodeJS.Timeout | null = null;
  private static backendWatchdogTimer: NodeJS.Timeout | null = null;
  private static isRecoveringBackend = false;

  static getFrontendPort(): number {
    return this.activeFrontendPort;
  }

  static canBindPort(port: number, host = '127.0.0.1'): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const server = net.createServer();
      server.unref();
      server.once('error', () => {
        try {
          server.close();
        } catch {}
        resolve(false);
      });
      server.once('listening', () => {
        server.close(() => resolve(true));
      });
      try {
        server.listen(port, host);
      } catch {
        resolve(false);
      }
    });
  }

  static async findAvailablePort(preferredPort = 3010, host = '127.0.0.1'): Promise<number> {
    for (let port = preferredPort; port <= preferredPort + 25; port++) {
      if (await this.canBindPort(port, host)) {
        return port;
      }
    }
    return new Promise<number>((resolve) => {
      const server = net.createServer();
      server.unref();
      server.once('error', () => resolve(preferredPort));
      server.listen(0, host, () => {
        const addr = server.address();
        const assigned = typeof addr === 'object' && addr ? addr.port : preferredPort;
        server.close(() => resolve(assigned));
      });
    });
  }

  static checkPortOnce(port: number, host: string, timeoutMs = 300): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(timeoutMs);
      socket.on('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('error', () => {
        socket.destroy();
        resolve(false);
      });
      socket.on('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.connect(port, host);
    });
  }

  static async waitForPort(port: number, host = '127.0.0.1', timeoutMs = 45000): Promise<boolean> {
    const startTime = Date.now();
    let attempt = 0;
    while (Date.now() - startTime < timeoutMs) {
      const isListening = await this.checkPortOnce(port, host, 250);
      if (isListening) return true;
      if (host === '127.0.0.1' && attempt % 4 === 3) {
        const isLocalhost = await this.checkPortOnce(port, 'localhost', 250);
        if (isLocalhost) return true;
      }
      attempt++;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  }

  static killPort(port: number) {
    if (process.platform === 'win32') {
      try {
        const out = require('child_process').execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        const lines = out.trim().split('\n');
        for (const line of lines) {
          const parts = line.trim().split(/\s+/);
          const pid = parts[parts.length - 1];
          if (pid && Number(pid) > 0 && Number(pid) !== process.pid) {
            try {
              supervisorLog(`🛑 [SUPERVISOR] Freeing port ${port} by terminating PID ${pid}`);
              require('child_process').execSync(`taskkill /pid ${pid} /f /t`, { stdio: 'ignore' });
            } catch {}
          }
        }
      } catch {}
    }
  }

  static async isHttpHealthy(port: number, path = '/health'): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const req = http.get({ host: '127.0.0.1', port, path, timeout: 1500 }, (res) => {
        resolve(Boolean(res.statusCode && res.statusCode >= 200 && res.statusCode < 500));
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });
    });
  }

  static async waitForHttpHealthy(port: number, healthPath = '/health', timeoutMs = 60000): Promise<boolean> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (await this.isHttpHealthy(port, healthPath)) {
        return true;
      }
      await new Promise((r) => setTimeout(r, 350));
    }
    return false;
  }

  static getResourcesDir(projectRoot: string): string {
    const candidates = [
      process.resourcesPath,
      path.resolve(app.getAppPath(), '..'),
      path.resolve(projectRoot, 'desktop', 'resources'),
      path.resolve(projectRoot, 'desktop', 'dist-installer', 'win-unpacked', 'resources'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(path.join(c, 'server', 'server.js')) || fs.existsSync(path.join(c, 'bin', 'node.exe'))) {
        return c;
      }
    }
    return process.resourcesPath;
  }

  static getNodeBinary(projectRoot: string): string {
    const resourcesDir = this.getResourcesDir(projectRoot);
    const candidates = [
      path.join(resourcesDir, 'bin', 'node.exe'),
      path.resolve(projectRoot, 'resources', 'bin', 'node.exe'),
      path.resolve(projectRoot, 'desktop', 'resources', 'bin', 'node.exe'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return 'node';
  }

  static async ensureMongoRunning(): Promise<boolean> {
    supervisorLog('🔍 [SUPERVISOR] Checking MongoDB status on 127.0.0.1:27017...');
    const isAlreadyRunning = await this.checkPortOnce(27017, '127.0.0.1', 300);
    if (isAlreadyRunning) {
      supervisorLog('✅ [SUPERVISOR] MongoDB is already running on port 27017.');
      return true;
    }

    // 1. أولاً: محاولة تشغيل خدمة MongoDB المثبّتة في ويندوز لمنع ازدواجية مسار قاعدة البيانات بعد إعادة التشغيل
    if (process.platform === 'win32') {
      try {
        supervisorLog('🍃 [SUPERVISOR] Attempting to start installed Windows MongoDB Service first...');
        require('child_process').execSync(
          'powershell -NoProfile -Command "$s = Get-Service -Name *mongo* -ErrorAction SilentlyContinue | Select-Object -First 1; if ($s -and $s.Status -ne \'Running\') { Start-Service $s.Name -ErrorAction SilentlyContinue }"',
          { stdio: 'ignore', timeout: 7000, windowsHide: true }
        );
        const serviceReady = await this.waitForPort(27017, '127.0.0.1', 6000);
        if (serviceReady) {
          supervisorLog('✅ [SUPERVISOR] Windows MongoDB Service started cleanly on port 27017.');
          return true;
        }
      } catch {}
    }

    supervisorLog('⚠️ [SUPERVISOR] MongoDB Windows Service not active. Falling back to local mongod.exe...');
    const baseDataDir = fs.existsSync('D:\\') ? 'D:\\ClinicDrAmrData' : 'C:\\ClinicDrAmrData';
    const dbPath = path.join(baseDataDir, 'database');
    const uploadsPath = path.join(baseDataDir, 'uploads');

    try {
      if (!fs.existsSync(dbPath)) fs.mkdirSync(dbPath, { recursive: true });
      if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });
    } catch (err) {
      supervisorLog(`Could not initialize ${baseDataDir} directories: ${err}`);
    }

    const candidates = [
      'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe',
      'C:\\Program Files\\MongoDB\\Server\\8.0\\bin\\mongod.exe',
      'C:\\Program Files\\MongoDB\\Server\\7.0\\bin\\mongod.exe',
      'C:\\Program Files\\MongoDB\\Server\\6.0\\bin\\mongod.exe',
      'D:\\ClinicDrAmrData\\bin\\mongod.exe',
    ];

    let mongodExe: string | null = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        mongodExe = c;
        break;
      }
    }

    if (!mongodExe && fs.existsSync('C:\\Program Files\\MongoDB\\Server')) {
      try {
        const dirs = fs.readdirSync('C:\\Program Files\\MongoDB\\Server');
        for (const dir of dirs) {
          const testP = path.join('C:\\Program Files\\MongoDB\\Server', dir, 'bin', 'mongod.exe');
          if (fs.existsSync(testP)) {
            mongodExe = testP;
            break;
          }
        }
      } catch {}
    }

    if (mongodExe) {
      supervisorLog(`🍃 [SUPERVISOR] Auto-starting MongoDB Community (${mongodExe}) with 256MB cache cap...`);
      const mongoChild = spawn(
        mongodExe,
        [
          '--dbpath',
          dbPath,
          '--bind_ip',
          '127.0.0.1',
          '--port',
          '27017',
          '--wiredTigerCacheSizeGB',
          '0.25',
        ],
        {
          stdio: 'ignore',
          detached: true,
        }
      );
      mongoChild.unref();
      this.children.push(mongoChild);

      const ready = await this.waitForPort(27017, '127.0.0.1', 12000);
      if (ready) {
        supervisorLog('✅ [SUPERVISOR] MongoDB successfully started in background.');
        return true;
      }
    }

    supervisorLog('⚠️ [SUPERVISOR] mongod.exe not found for auto-start. Expecting Windows Service.');
    return false;
  }

  static startBackendWatchdog(projectRoot: string) {
    this.lastProjectRoot = projectRoot;
    if (this.backendWatchdogTimer) {
      clearInterval(this.backendWatchdogTimer);
      this.backendWatchdogTimer = null;
    }
    this.backendWatchdogTimer = setInterval(async () => {
      if (this.hasStopped || !this.startedBackendServer || this.isRecoveringBackend) return;
      const healthy = await this.isHttpHealthy(4010, '/health');
      if (healthy) {
        this.backendRestartAttempts = 0;
        return;
      }
      await this.recoverAfterSystemResume(projectRoot);
    }, 30_000);
    this.backendWatchdogTimer.unref();
  }

  static async recoverAfterSystemResume(projectRoot?: string): Promise<boolean> {
    const targetRoot = projectRoot || this.lastProjectRoot;
    if (!targetRoot || this.hasStopped || !this.startedBackendServer || this.isRecoveringBackend) {
      return false;
    }
    const alreadyOk = await this.isHttpHealthy(4010, '/health');
    if (alreadyOk) {
      this.backendRestartAttempts = 0;
      return true;
    }
    this.isRecoveringBackend = true;
    try {
      supervisorLog('🔄 [WATCHDOG] Local API Server (4010) unresponsive; auto-recovering MongoDB & API...');
      await this.ensureMongoRunning();
      await this.startServerBackend(targetRoot);
      const ok = await this.waitForHttpHealthy(4010, '/health', 25000);
      supervisorLog(ok ? '✅ [WATCHDOG] Local API Server recovered cleanly.' : '⚠️ [WATCHDOG] API recovery timed out.');
      if (ok) this.backendRestartAttempts = 0;
      return ok;
    } finally {
      this.isRecoveringBackend = false;
    }
  }

  static async startServerBackend(projectRoot: string): Promise<ChildProcess | null> {
    this.lastProjectRoot = projectRoot;
    const isAlreadyRunning = await this.checkPortOnce(4010, '127.0.0.1', 250);
    if (isAlreadyRunning) {
      const healthy = await this.isHttpHealthy(4010, '/health');
      if (healthy) {
        supervisorLog('✅ [SUPERVISOR] Central Express API Server is already running and healthy on port 4010.');
        return null;
      }
      supervisorLog('⚠️ [SUPERVISOR] Port 4010 is occupied by an unresponsive process. Terminating old process...');
      this.killPort(4010);
      await new Promise((r) => setTimeout(r, 2000));
      // تحقق ثانٍ — إذا لا يزال محتلاً أعد المحاولة
      const stillOccupied = await this.checkPortOnce(4010, '127.0.0.1');
      if (stillOccupied) {
        supervisorLog('⚠️ [SUPERVISOR] Port 4010 still occupied after first kill, retrying...');
        this.killPort(4010);
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
    supervisorLog('🚀 [SUPERVISOR] Starting Central Express API Server in background...');
    const resourcesDir = this.getResourcesDir(projectRoot);
    const packagedServer = path.join(resourcesDir, 'server', 'server.js');
    const devServerDir = path.resolve(projectRoot, 'server');
    const devBundledServer = path.resolve(projectRoot, 'desktop', 'resources', 'server', 'server.js');

    const candidates = [
      packagedServer,
      devBundledServer,
      path.join(devServerDir, 'server.js'),
      path.join(devServerDir, 'dist', 'bundle.js'),
      path.join(devServerDir, 'dist', 'src', 'server.js'),
    ];

    let scriptPath: string | null = null;
    let cwd = resourcesDir;

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        scriptPath = c;
        cwd = path.dirname(c);
        break;
      }
    }

    let command = this.getNodeBinary(projectRoot);
    let args: string[] = [];

    if (!app.isPackaged) {
      // وضع التطوير (Live Development Mode): تشغيل كود TypeScript المباشر فورياً
      cwd = devServerDir;
      command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
      args = ['run', 'start:dev'];
    } else if (scriptPath) {
      args = [scriptPath];
    } else {
      cwd = devServerDir;
      command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
      args = ['run', 'start:dev'];
    }

    supervisorLog(`[SUPERVISOR] Backend spawn: command=${command}, args=${args.join(' ')}, cwd=${cwd}`);

    const rawLicKey = LicenseManager.getRawLicenseKey() || '';
    const machineId = LicenseManager.getMachineId();
    const defaultStorage = fs.existsSync('D:\\') ? 'D:/ClinicDrAmrData/uploads' : 'C:/ClinicDrAmrData/uploads';

    const isRunningDevServer = !app.isPackaged || !scriptPath;
    const backendHeapMb = isRunningDevServer ? 1024 : IS_LOW_SPEC_PC ? 512 : 768;

    const child = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        PORT: '4010',
        NODE_ENV: 'production',
        NODE_OPTIONS: `--max-old-space-size=${backendHeapMb}`,
        CLINIC_SERVER_AUTHORIZED: 'true',
        CLINIC_MACHINE_HWID: machineId,
        CLINIC_LICENSE_KEY: rawLicKey,
        MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/clinic-dr-amr',
        JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || 'clinic_dramr_access_secret_key_1234567890abcdef9876543210dramr',
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'clinic_dramr_refresh_secret_key_1234567890abcdef9876543210dramr',
        JWT_ACCESS_TTL: '315360000',
        JWT_REFRESH_TTL: '315360000',
        LOCAL_STORAGE_PATH: process.env.LOCAL_STORAGE_PATH || defaultStorage,
        STORAGE_DRIVER: 'local',
      },
      stdio: 'pipe',
      shell: process.platform === 'win32' && command.endsWith('.cmd'),
    });

    child.stdout?.on('data', (data) => {
      const text = data.toString().trim();
      if (!text) return;
      // في النسخة المثبتة نكتفي بتسجيل رسائل الإقلاع والأخطاء لمنع تضخم ملف اللوج وإبطاء القرص
      if (!app.isPackaged || /running on|Connected|Error|ERROR|WARN|SEED|SOCKET/i.test(text)) {
        supervisorLog(`[API-OUT] ${text.slice(0, 500)}`);
      }
    });

    child.stderr?.on('data', (data) => {
      const text = data.toString().trim();
      if (!text || text.includes('injected env')) return;
      supervisorLog(`[API-ERR] ${text.slice(0, 800)}`);
    });

    child.on('exit', (code, signal) => {
      if (this.hasStopped) return;
      supervisorLog(`⚠️ [API-EXIT] Backend exited unexpectedly (code=${code}, signal=${signal || 'none'}).`);
      if (this.backendRestartAttempts < 10 && !this.backendRestartTimer) {
        this.backendRestartAttempts += 1;
        const delayMs = Math.min(15000, 2000 * this.backendRestartAttempts);
        supervisorLog(`🔄 [WATCHDOG] Scheduling backend auto-restart #${this.backendRestartAttempts} in ${delayMs}ms...`);
        this.backendRestartTimer = setTimeout(() => {
          this.backendRestartTimer = null;
          if (!this.hasStopped && this.lastProjectRoot) {
            void this.recoverAfterSystemResume(this.lastProjectRoot);
          }
        }, delayMs);
      }
    });

    this.hasStopped = false;
    this.startedBackendServer = true;
    this.children.push(child);
    this.startBackendWatchdog(projectRoot);
    return child;
  }

  private static findStandaloneServer(baseDir: string): { scriptPath: string; cwd: string } | null {
    const candidates = [
      path.join(baseDir, 'server.js'),
      path.join(baseDir, 'desktop', 'ui', 'server.js'),
      path.join(baseDir, '.next', 'standalone', 'server.js'),
      path.join(baseDir, '.next', 'standalone', 'desktop', 'ui', 'server.js'),
    ];

    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return { scriptPath: c, cwd: path.dirname(c) };
      }
    }
    return null;
  }

  /**
   * يتحقق إذا كان المنفذ محجوزاً من Windows (Hyper-V / WinNAT Dynamic Port Exclusion)
   * ويحاول تحريره تلقائياً عبر إعادة تشغيل WinNAT
   */
  static async releaseWindowsPortExclusion(port: number): Promise<void> {
    if (process.platform !== 'win32') return;
    try {
      const { execSync } = require('child_process');
      // تحقق إذا كان المنفذ في نطاق محجوز
      const ranges = execSync('netsh int ipv4 show excludedportrange protocol=tcp', {
        encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      });
      const isExcluded = ranges.split('\n').some((line: string) => {
        const m = line.trim().match(/(\d+)\s+(\d+)/);
        if (!m) return false;
        return port >= Number(m[1]) && port <= Number(m[2]);
      });

      if (!isExcluded) return; // المنفذ حر — لا شيء للعمل

      supervisorLog(`⚠️ [SUPERVISOR] Port ${port} is in Windows excluded range. Attempting WinNAT restart...`);
      execSync('net stop winnat', { stdio: 'ignore' });
      await new Promise((r) => setTimeout(r, 800));
      execSync('net start winnat', { stdio: 'ignore' });
      await new Promise((r) => setTimeout(r, 500));
      supervisorLog(`✅ [SUPERVISOR] WinNAT restarted — port ${port} should now be available.`);
    } catch {
      // silent — لو فشل (صلاحيات) نكمل بدون توقف
      supervisorLog(`ℹ️ [SUPERVISOR] Could not auto-release port ${port} exclusion (may need admin). Continuing...`);
    }
  }

  static async startNextFrontend(projectRoot: string, apiUrl = 'http://127.0.0.1:4010/api/v1'): Promise<ChildProcess | null> {
    const isAlreadyRunning = await this.checkPortOnce(3010, '127.0.0.1', 250);
    if (isAlreadyRunning) {
      const healthy = await this.isHttpHealthy(3010, '/');
      if (healthy && !app.isPackaged) {
        this.activeFrontendPort = 3010;
        supervisorLog('✅ [SUPERVISOR] Next.js UI Frontend is already running and healthy on port 3010 (dev).');
        return null;
      }
      supervisorLog(
        healthy
          ? '🔄 [SUPERVISOR] Replacing leftover packaged Next.js process on port 3010 with fresh build/API_URL...'
          : '⚠️ [SUPERVISOR] Port 3010 is occupied by an unresponsive process. Terminating old process...'
      );
      this.killPort(3010);
      await new Promise((r) => setTimeout(r, 1000));
      const stillOccupied = await this.checkPortOnce(3010, '127.0.0.1', 250);
      if (stillOccupied) {
        supervisorLog('⚠️ [SUPERVISOR] Port 3010 still occupied after first kill, retrying...');
        this.killPort(3010);
        await new Promise((r) => setTimeout(r, 1500));
      }
    }

    // نتحقق بسرعة من قابلية ربط 3010 أولاً لتفادي تشغيل netsh البطيء في كل إقلاع إذا كان المنفذ حراً
    let uiPort = 3010;
    const canBindDefault = await this.canBindPort(3010, '127.0.0.1');
    if (!canBindDefault) {
      await this.releaseWindowsPortExclusion(3010);
      uiPort = await this.findAvailablePort(3010, '127.0.0.1');
    }
    this.activeFrontendPort = uiPort;
    if (uiPort !== 3010) {
      supervisorLog(`ℹ️ [SUPERVISOR] Port 3010 unavailable on 127.0.0.1; switching Next.js UI automatically to free port ${uiPort}.`);
    }

    supervisorLog(`🚀 [SUPERVISOR] Starting Next.js UI Frontend on 127.0.0.1:${uiPort} (Connecting to ${apiUrl})...`);
    const resourcesDir = this.getResourcesDir(projectRoot);
    const desktopUiDir = path.resolve(projectRoot, 'desktop', 'ui');

    const searchDirs = [
      path.join(resourcesDir, 'frontend', 'desktop', 'ui'),
      path.join(resourcesDir, 'frontend'),
      path.join(desktopUiDir, '.next', 'standalone', 'desktop', 'ui'),
      path.join(desktopUiDir, '.next', 'standalone'),
      desktopUiDir,
    ];

    let resolved: { scriptPath: string; cwd: string } | null = null;
    for (const dir of searchDirs) {
      if (fs.existsSync(dir)) {
        resolved = this.findStandaloneServer(dir);
        if (resolved) {
          supervisorLog(`[SUPERVISOR] Found Next.js standalone server at: ${resolved.scriptPath}`);
          break;
        }
      }
    }

    let command = this.getNodeBinary(projectRoot);
    let args: string[] = [];
    let cwd = desktopUiDir;

    if (!app.isPackaged) {
      // وضع التطوير (Live Development Mode): تشغيل Next.js dev server بالتحديث الفوري دائماً حتى لو وُجد مجلد standalone
      command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
      args = ['exec', 'next', 'dev', '-p', String(uiPort), '-H', '127.0.0.1'];
      cwd = desktopUiDir;
    } else if (resolved) {
      args = [resolved.scriptPath];
      cwd = resolved.cwd;
    } else {
      command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
      args = ['exec', 'next', 'dev', '-p', String(uiPort), '-H', '127.0.0.1'];
      cwd = desktopUiDir;
    }

    supervisorLog(`[SUPERVISOR] Frontend spawn: command=${command}, args=${args.join(' ')}, cwd=${cwd}`);

    const socketUrl = apiUrl.replace(/\/api\/v1\/?$/, '');

    const isRunningNextDev = !app.isPackaged || !resolved;
    const frontendHeapMb = isRunningNextDev ? 2048 : IS_LOW_SPEC_PC ? 384 : 512;

    const child = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        PORT: String(uiPort),
        HOSTNAME: '127.0.0.1',
        NODE_OPTIONS: `--max-old-space-size=${frontendHeapMb}`,
        API_URL: apiUrl,
        NEXT_PUBLIC_API_URL: apiUrl,
        NEXT_PUBLIC_SOCKET_URL: socketUrl,
        NEXTAUTH_SECRET: 'dr_amr_clinic_nextauth_secret_9f8e7d6c5b4a32109876543210dramr',
        NEXTAUTH_URL: `http://127.0.0.1:${uiPort}`,
        NEXTAUTH_SESSION_MAX_AGE: '315360000',
        NEXT_AUTH_SESSION_COOKIE_NAME: 'dr-amr-clinic.session-token',
        NODE_ENV: !app.isPackaged ? 'development' : 'production',
      },
      stdio: 'pipe',
      shell: process.platform === 'win32' && command.endsWith('.cmd'),
    });

    child.stdout?.on('data', (data) => {
      const text = data.toString().trim();
      if (!text) return;
      if (!app.isPackaged || /Ready|Listening|Error|ERROR|WARN/i.test(text)) {
        supervisorLog(`[NEXT-OUT] ${text.slice(0, 500)}`);
      }
    });

    child.stderr?.on('data', (data) => {
      const text = data.toString().trim();
      if (!text) return;
      supervisorLog(`[NEXT-ERR] ${text.slice(0, 800)}`);
    });

    this.hasStopped = false;
    this.children.push(child);
    return child;
  }

  static stopAll() {
    if (this.backendRestartTimer) {
      clearTimeout(this.backendRestartTimer);
      this.backendRestartTimer = null;
    }
    if (this.backendWatchdogTimer) {
      clearInterval(this.backendWatchdogTimer);
      this.backendWatchdogTimer = null;
    }
    if (this.hasStopped && this.children.length === 0) {
      return;
    }
    this.hasStopped = true;
    supervisorLog('🛑 [SUPERVISOR] Terminating all background processes...');
    for (const child of this.children) {
      try {
        if (process.platform === 'win32' && child.pid) {
          try {
            require('child_process').execSync(`taskkill /pid ${child.pid} /f /t`, { stdio: 'ignore' });
          } catch {}
        } else {
          child.kill('SIGKILL');
        }
      } catch (err) {
        supervisorLog(`⚠️ Error stopping child process: ${err}`);
      }
    }
    this.children = [];
    this.killPort(this.activeFrontendPort);
    if (this.startedBackendServer) {
      this.killPort(4010);
      this.startedBackendServer = false;
    }
    flushSupervisorLog();
  }
}
