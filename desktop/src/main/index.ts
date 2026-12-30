import { app, BrowserWindow, ipcMain, dialog, Menu, shell, powerMonitor } from 'electron';
import path from 'path';
import os from 'os';
import http from 'http';
import fs from 'fs';
import { spawnSync } from 'child_process';
import { autoUpdater } from 'electron-updater';
import { ConfigManager } from './config-manager';
import { ProcessSupervisor } from './process-supervisor';
import { LicenseManager } from './license-manager';
import { SonarWatcher } from './sonar-watcher';

// Register custom local protocol for instant Ultrasound / Sonar video playback with Range seeking
SonarWatcher.registerSchemePrivileges();

// ─── Low-Spec Clinic PC Optimizations (RAM / Disk / GPU) ───────────────────────
const TOTAL_RAM_GB = os.totalmem() / (1024 * 1024 * 1024);
const CPU_CORES = Math.max(1, os.cpus().length);
const IS_LOW_SPEC_PC = TOTAL_RAM_GB <= 4.5 || CPU_CORES <= 2;

try {
  // تقليل استهلاك القرص وكارت الشاشة مع حد ذاكرة آمن يمنع تجمد الواجهة (Not Responding)
  app.commandLine.appendSwitch(
    'js-flags',
    IS_LOW_SPEC_PC ? '--max-old-space-size=512' : '--max-old-space-size=768'
  );
  app.commandLine.appendSwitch('disk-cache-size', String(40 * 1024 * 1024));
  app.commandLine.appendSwitch(
    'disable-features',
    'HardwareMediaKeyHandling,MediaRouter,CalculateNativeWinOcclusion,Translate,BackForwardCache,Vulkan,SkiaGraphite'
  );
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');

  // إيقاف تسريع كارت الشاشة تلقائياً على الأجهزة ذات الرام المنخفضة جداً أو عند تفعيل المستخدم له
  const bootCfg = ConfigManager.load();
  if (bootCfg.disableHardwareAcceleration === true || TOTAL_RAM_GB <= 3.5) {
    app.disableHardwareAcceleration();
  }
} catch {}

// ─── Lightweight Buffered Logger with Automatic 2MB Rotation ───────────────────
const MAX_LOG_BYTES = 2 * 1024 * 1024;
let logBuffer: string[] = [];
let logFlushTimer: NodeJS.Timeout | null = null;
let logInitialized = false;

function getLogFilePath(): string {
  return path.join(app.getPath('userData'), 'desktop.log');
}

function rotateLogIfOversized(logPath: string) {
  try {
    if (fs.existsSync(logPath)) {
      const stat = fs.statSync(logPath);
      if (stat.size > MAX_LOG_BYTES) {
        const oldPath = `${logPath}.old`;
        try {
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch {}
        fs.renameSync(logPath, oldPath);
      }
    }
  } catch {}
}

function flushLogBuffer(sync = false) {
  if (logFlushTimer) {
    clearTimeout(logFlushTimer);
    logFlushTimer = null;
  }
  if (logBuffer.length === 0) return;
  const chunk = logBuffer.join('');
  logBuffer = [];
  try {
    const logPath = getLogFilePath();
    if (!logInitialized) {
      logInitialized = true;
      rotateLogIfOversized(logPath);
    }
    if (sync) {
      fs.appendFileSync(logPath, chunk, 'utf8');
    } else {
      fs.promises.appendFile(logPath, chunk, 'utf8').catch(() => {});
    }
  } catch {}
}

export function appLog(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  logBuffer.push(line);
  if (logBuffer.length >= 25) {
    flushLogBuffer(false);
  } else if (!logFlushTimer) {
    logFlushTimer = setTimeout(() => flushLogBuffer(false), 1500);
  }
  if (!app.isPackaged) {
    console.log(msg);
  }
}

appLog(
  `--- APP PROCESS LAUNCHED (PID: ${process.pid}, isPackaged: ${app.isPackaged}, RAM: ${TOTAL_RAM_GB.toFixed(1)}GB, CPUs: ${CPU_CORES}, lowSpec: ${IS_LOW_SPEC_PC}) ---`
);

process.on('uncaughtException', (err) => {
  appLog(`[FATAL UNCAUGHT] ${err?.stack || err}`);
  flushLogBuffer(true);
});
process.on('unhandledRejection', (reason) => {
  appLog(`[FATAL REJECTION] ${reason}`);
  flushLogBuffer(true);
});

let mainWindow: BrowserWindow | null = null;
const isDev = process.env.NODE_ENV !== 'production';
const projectRoot = path.resolve(__dirname, '../../../');

appLog(`🚀 [BOOT] Starting Clinic Desktop app. isPackaged=${app.isPackaged}, root=${projectRoot}`);

const gotTheLock = app.requestSingleInstanceLock();
appLog(`🔒 [LOCK] gotTheLock = ${gotTheLock}`);
if (!gotTheLock) {
  appLog('⚠️ [BOOT] Another instance is already running. Quitting.');
  app.quit();
} else {
  app.on('second-instance', () => {
    appLog('ℹ️ [BOOT] Second instance opened. Focusing existing window.');
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    } else {
      createWindow();
    }
  });
}

function getLanIps(): Array<{ name: string; ip: string }> {
  const interfaces = os.networkInterfaces();
  const results: Array<{ name: string; ip: string }> = [];
  for (const [name, nets] of Object.entries(interfaces)) {
    if (!nets) continue;
    for (const net of nets) {
      if (net.family === 'IPv4' && !net.internal) {
        results.push({ name, ip: net.address });
      }
    }
  }
  return results;
}

async function testConnection(ip: string, port: number): Promise<{ success: boolean; latency?: number; error?: string }> {
  const startTime = Date.now();
  return new Promise((resolve) => {
    const req = http.get(
      {
        host: ip,
        port,
        path: '/health',
        timeout: 4000,
      },
      (res) => {
        const latency = Date.now() - startTime;
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true, latency });
        } else {
          resolve({ success: false, error: `Server returned HTTP ${res.statusCode}` });
        }
      }
    );

    req.on('error', (err) => {
      resolve({ success: false, error: err.message });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ success: false, error: 'Connection timed out' });
    });
  });
}

async function bootServicesAndLoadUrl() {
  if (!mainWindow) return;

  // 1. التحقق من الترخيص وبصمة الجهاز (Machine Lock Security)
  const licenseCheck = LicenseManager.checkInstalledLicense();
  if (!licenseCheck.valid) {
    const hwid = LicenseManager.getMachineId();
    appLog(`🔒 [LICENSE] Machine is not activated (${hwid}). Showing activation screen. Reason: ${licenseCheck.error}`);
    const activateHtmlPath = path.resolve(__dirname, '../renderer/activate.html');
    mainWindow.loadFile(activateHtmlPath);
    return;
  }
  appLog(`✅ [LICENSE] Valid license verified for: ${licenseCheck.info?.clientName} (HWID: ${licenseCheck.info?.machineId})`);

  const config = ConfigManager.load();
  appLog(`🔧 [CONFIG] Loaded mode: ${config.mode}, ip: ${config.serverIp}, port: ${config.serverPort}`);

  if (config.mode === 'unconfigured') {
    appLog('ℹ️ [BOOT] Mode is unconfigured. Showing Setup Wizard.');
    const setupHtmlPath = path.resolve(__dirname, '../renderer/setup.html');
    mainWindow.loadFile(setupHtmlPath);
    return;
  }

  let uiPort = ProcessSupervisor.getFrontendPort();
  let nextReady = false;

  if (config.mode === 'client') {
    const apiUrl = `http://${config.serverIp || '127.0.0.1'}:${config.serverPort || 4010}/api/v1`;
    appLog(`💻 [DESKTOP] Launching in Doctor Workstation Client Mode (Target: ${apiUrl})...`);
    await ProcessSupervisor.startNextFrontend(projectRoot, apiUrl);
    uiPort = ProcessSupervisor.getFrontendPort();
    appLog(`⏳ [DESKTOP] Waiting for Next.js UI on 127.0.0.1:${uiPort}...`);
    nextReady = await ProcessSupervisor.waitForPort(uiPort, '127.0.0.1', 60000);
    appLog(`🌐 [DESKTOP] Next.js UI on port ${uiPort} ready: ${nextReady}`);
  } else {
    // Default to Server Mode (Reception Central Host) — تشغيل الخادم والواجهة بالتوازي لتسريع الإقلاع
    appLog('🏥 [DESKTOP] Launching in Dr. Amr Central Server Mode (Parallel Boot)...');
    await ProcessSupervisor.ensureMongoRunning();
    await Promise.all([
      ProcessSupervisor.startServerBackend(projectRoot),
      ProcessSupervisor.startNextFrontend(projectRoot, 'http://127.0.0.1:4010/api/v1'),
    ]);

    uiPort = ProcessSupervisor.getFrontendPort();
    appLog(`⏳ [DESKTOP] Waiting in parallel for healthy API (4010/health) and UI (${uiPort})...`);
    const [serverReady, frontendReady] = await Promise.all([
      ProcessSupervisor.waitForHttpHealthy(4010, '/health', 60000),
      ProcessSupervisor.waitForPort(uiPort, '127.0.0.1', 60000),
    ]);
    nextReady = frontendReady;
    appLog(`📡 [DESKTOP] Parallel boot result — API 4010: ${serverReady}, UI ${uiPort}: ${nextReady}`);

    if (!serverReady) {
      const isMongoUp = await ProcessSupervisor.checkPortOnce(27017, '127.0.0.1', 350);
      appLog(`🔍 [DIAGNOSTIC] MongoDB on port 27017 active: ${isMongoUp}`);
      if (mainWindow && !mainWindow.isDestroyed()) {
        const errorTitle = !isMongoUp ? 'قاعدة البيانات (MongoDB) متوقفة' : 'تعذر تشغيل خادم العيادة (API 4010)';
        const errorDesc = !isMongoUp
          ? 'يتطلب تشغيل المنظومة كجهاز رئيسي أن تكون خدمة MongoDB قيد التشغيل على هذا الجهاز.<br><br><b>طريقة الحل:</b><br>1. افتح نافذة Services في ويندوز (أو اضغط Win+R واكتب services.msc).<br>2. ابحث عن خدمة <b>MongoDB Server</b> واضغط عليها Start.<br>3. أو قم بتثبيت MongoDB Community كـ Windows Service.'
          : 'تعذر بدء خدمة الخادم على المنفذ 4010. قد يكون المنفذ مستخدماً أو حدث خطأ في الصلاحيات.';
        mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`
          <!DOCTYPE html>
          <html dir="rtl" lang="ar">
          <head>
            <meta charset="utf-8">
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #071E18; color: #FFFFFF; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
              .card { background: #0B2A22; border: 1px solid rgba(69, 219, 165, 0.25); border-radius: 16px; padding: 32px; max-width: 520px; width: 100%; text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
              .icon { width: 56px; height: 56px; border-radius: 14px; background: rgba(239, 68, 68, 0.15); color: #EF4444; display: inline-flex; align-items: center; justify-content: center; font-size: 28px; margin-bottom: 16px; }
              h2 { font-size: 20px; font-weight: 700; color: #FFFFFF; margin: 0 0 12px 0; }
              p { font-size: 14px; line-height: 1.7; color: #D0E5DC; margin: 0 0 24px 0; text-align: right; }
              .actions { display: flex; gap: 12px; justify-content: center; }
              .btn-primary { background: #0B7B5E; color: #FFFFFF; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; transition: 0.2s; }
              .btn-primary:hover { background: #074C3A; }
              .btn-secondary { background: rgba(255,255,255,0.08); color: #D0E5DC; border: 1px solid rgba(255,255,255,0.15); padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="icon">⚠️</div>
              <h2>${errorTitle}</h2>
              <p>${errorDesc}</p>
              <div class="actions">
                <button class="btn-primary" onclick="location.reload()">إعادة الفحص والمحاولة</button>
                <button class="btn-secondary" onclick="if (window.electronAPI && window.electronAPI.openSetup) { window.electronAPI.openSetup(); } else { location.reload(); }">إعدادات وضع التشغيل (الربط كجهاز فرعي)</button>
              </div>
            </div>
          </body>
          </html>
        `));
        return;
      }
    }
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    if (nextReady) {
      appLog(`🚀 [DESKTOP] Loading http://127.0.0.1:${uiPort} in main window.`);
      mainWindow.loadURL(`http://127.0.0.1:${uiPort}`);
    } else {
      appLog('❌ [DESKTOP] Next.js UI timed out. Showing fallback error page.');
      mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #071E18; color: #FFFFFF; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
            .card { background: #0B2A22; border: 1px solid rgba(69, 219, 165, 0.25); border-radius: 16px; padding: 32px; max-width: 500px; width: 100%; text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
            .icon { width: 56px; height: 56px; border-radius: 14px; background: rgba(239, 68, 68, 0.15); color: #EF4444; display: inline-flex; align-items: center; justify-content: center; font-size: 28px; margin-bottom: 16px; }
            h2 { font-size: 20px; font-weight: 700; color: #FFFFFF; margin: 0 0 10px 0; }
            p { font-size: 14px; line-height: 1.6; color: #D0E5DC; margin: 0 0 24px 0; }
            .actions { display: flex; gap: 12px; justify-content: center; }
            .btn-primary { background: #0B7B5E; color: #FFFFFF; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer; transition: 0.2s; }
            .btn-primary:hover { background: #074C3A; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="icon">⏱️</div>
            <h2>استغرق بدء الواجهة وقتاً أطول من المتوقع</h2>
            <p>قد تكون الخدمة بصدد التهيئة لأول مرة أو هناك تعارض في منفذ التشغيل (Port ${uiPort}).</p>
            <div class="actions">
              <button class="btn-primary" onclick="location.reload()">إعادة المحاولة</button>
              <button class="btn-secondary" onclick="if (window.electronAPI && window.electronAPI.openSetup) { window.electronAPI.openSetup(); } else { location.reload(); }">إعدادات الوضع والاتصال</button>
            </div>
          </div>
        </body>
        </html>
      `));
    }
  }
}

function buildMenu() {
  const template: any[] = [
    {
      label: 'النظام',
      submenu: [
        {
          label: 'إعدادات وضع التشغيل (الاستقبال / الطبيب)',
          click: () => {
            if (mainWindow) {
              const setupHtmlPath = path.resolve(__dirname, '../renderer/setup.html');
              mainWindow.loadFile(setupHtmlPath);
            }
          },
        },
        {
          label: 'إعادة تحميل الصفحة',
          accelerator: 'F5',
          click: () => {
            BrowserWindow.getFocusedWindow()?.reload() ?? mainWindow?.reload();
          },
        },
        {
          label: 'وضع التوافق للأجهزة الضعيفة (إيقاف تسريع كارت الشاشة)',
          type: 'checkbox',
          checked: Boolean(ConfigManager.load().disableHardwareAcceleration),
          click: (menuItem: any) => {
            const next = Boolean(menuItem.checked);
            ConfigManager.save({ disableHardwareAcceleration: next });
            dialog
              .showMessageBox({
                type: 'info',
                title: 'إعدادات الأداء',
                message: next
                  ? 'تم تفعيل وضع التوافق للأجهزة الضعيفة (إيقاف تسريع كارت الشاشة). أعد تشغيل البرنامج لتطبيق التغيير.'
                  : 'تم إعادة تفعيل تسريع كارت الشاشة القياسي. أعد تشغيل البرنامج لتطبيق التغيير.',
                buttons: ['إعادة التشغيل الآن', 'لاحقاً'],
                defaultId: 0,
              })
              .then((res) => {
                if (res.response === 0) {
                  ProcessSupervisor.stopAll();
                  app.relaunch();
                  app.exit(0);
                }
              });
          },
        },
        { type: 'separator' },
        {
          label: 'خروج من البرنامج',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          },
        },
      ],
    },
    {
      label: 'تعديل',
      submenu: [
        { label: 'تراجع', accelerator: 'CmdOrCtrl+Z', role: 'undo' },
        { label: 'إعادة', accelerator: 'Shift+CmdOrCtrl+Z', role: 'redo' },
        { type: 'separator' },
        { label: 'قص', accelerator: 'CmdOrCtrl+X', role: 'cut' },
        {
          label: 'نسخ',
          click: () => BrowserWindow.getFocusedWindow()?.webContents.copy(),
        },
        {
          label: 'لصق',
          click: () => BrowserWindow.getFocusedWindow()?.webContents.paste(),
        },
        { label: 'حذف', role: 'delete' },
        { type: 'separator' },
        { label: 'تحديد الكل', accelerator: 'CmdOrCtrl+A', role: 'selectAll' },
      ],
    },
    {
      label: 'عرض وتكبير',
      submenu: [
        {
          label: 'تكبير الشاشة (Zoom In)',
          accelerator: 'CmdOrCtrl+=',
          role: 'zoomIn',
        },
        {
          label: 'تصغير الشاشة (Zoom Out)',
          accelerator: 'CmdOrCtrl+-',
          role: 'zoomOut',
        },
        {
          label: 'الحجم الطبيعي (100%)',
          accelerator: 'CmdOrCtrl+0',
          role: 'resetZoom',
        },
      ],
    },
    {
      label: 'معلومات الشبكة',
      submenu: [
        {
          label: 'عرض عنوان IP لهذا الجهاز',
          click: () => {
            const ips = getLanIps();
            const ipList = ips.map((i) => `• ${i.name}: ${i.ip}`).join('\n') || 'لا يوجد اتصال شبكي نشط';
            dialog.showMessageBox({
              type: 'info',
              title: 'عناوين الشبكة المحلية (LAN)',
              message: `عناوين هذا الجهاز على الشبكة:\n\n${ipList}\n\nاستخدم هذا العنوان للربط من جهاز الطبيب.`,
            });
          },
        },
      ],
    },
    {
      label: 'الترخيص والأمان',
      submenu: [
        {
          label: 'معلومات ترخيص هذا الجهاز',
          click: () => {
            const hwid = LicenseManager.getMachineId();
            const lic = LicenseManager.checkInstalledLicense();
            dialog.showMessageBox({
              type: lic.valid ? 'info' : 'warning',
              title: 'ترخيص منظومة ميدورا (Medora)',
              message: `كود بصمة هذا الجهاز (Machine ID):\n${hwid}\n\nحالة الترخيص: ${lic.valid ? 'مرخص ومفعل قانونياً بنجاح ✅' : 'غير مرخص ⚠️'}\nالمالك: ${lic.info?.clientName || 'غير مسجل'}\nالفئة: ${lic.info?.tier || '—'}`,
            });
          },
        },
      ],
    },
    {
      label: 'مساعدة',
      submenu: [
        {
          label: '🔄 التحقق من وجود تحديثات الآن',
          click: async () => {
            if (!app.isPackaged) {
              dialog.showMessageBox({
                type: 'info',
                title: 'التحديث التلقائي',
                message: 'التحديث التلقائي يعمل في النسخة المثبتة الرسمية (Packaged) فقط.',
              });
              return;
            }
            const showMsg = (opts: Electron.MessageBoxOptions) =>
              mainWindow && !mainWindow.isDestroyed()
                ? dialog.showMessageBox(mainWindow, opts)
                : dialog.showMessageBox(opts);
            const appUpdateCfg = path.join(process.resourcesPath || '', 'app-update.yml');
            if (!fs.existsSync(appUpdateCfg)) {
              showMsg({
                type: 'warning',
                title: 'التحديث التلقائي غير مهيأ',
                message: 'ملف إعدادات التحديث (app-update.yml) غير موجود في هذه النسخة.',
              });
              return;
            }
            try {
              isManualUpdateCheck = true;
              isMenuUpdateCheck = true;
              const res = await autoUpdater.checkForUpdates();
              const hasUpdate = Boolean(
                res &&
                  (res.isUpdateAvailable || res.downloadPromise) &&
                  isVersionNewer(res.updateInfo?.version, app.getVersion())
              );
              if (!hasUpdate) {
                isManualUpdateCheck = false;
                isMenuUpdateCheck = false;
                broadcastUpdateEvent('app:update-not-available', res?.updateInfo);
                showMsg({
                  type: 'info',
                  title: 'أحدث إصدار',
                  message: `البرنامج مُحدّث إلى آخر إصدار بالفعل (v${app.getVersion()})!`,
                });
              } else {
                showMsg({
                  type: 'info',
                  title: 'جاري تحميل التحديث',
                  message: `تم العثور على إصدار أحدث (v${res?.updateInfo?.version || ''}) وجاري تحميله الآن تلقائياً في الخلفية...\n\nستظهر لك نافذة تأكيد فور اكتمال التحميل لإعادة تشغيل البرنامج وتطبيق التحديث.`,
                });
              }
            } catch (err: any) {
              isManualUpdateCheck = false;
              isMenuUpdateCheck = false;
              showMsg({
                type: 'error',
                title: 'خطأ أثناء فحص التحديثات',
                message: 'تعذر الاتصال بـ GitHub أو التحقق من التحديثات:\n' + (err?.message || err),
              });
            }
          },
        },
        { type: 'separator' },
        {
          label: 'أدوات المطورين (DevTools)',
          accelerator: 'F12',
          click: () => {
            mainWindow?.webContents.toggleDevTools();
          },
        },
        {
          label: 'حول نظام العيادة',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'نظام إدارة العيادة',
              message: `ميدورا الدكتور عمرو - إصدار v${app.getVersion()}\nمبني باستخدام Next.js و Express و Electron مع دعم كامل للشبكة المحلية (المنافذ 3010 / 4010).`,
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function attachWindowHelpers(win: BrowserWindow) {
  const iconPath = path.resolve(__dirname, '../../resources/icon.ico');

  // دعم اختصارات التكبير والتصغير (Ctrl+ / Ctrl- / Ctrl+0) على أي لوحة مفاتيح (عربي/إنجليزي/أرقام)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || (!input.control && !input.meta)) return;

    const code = input.code;
    const key = input.key;
    const isZoomIn = key === '+' || key === '=' || code === 'Equal' || code === 'NumpadAdd';
    const isZoomOut = key === '-' || key === '_' || code === 'Minus' || code === 'NumpadSubtract';
    const isReset = key === '0' || code === 'Digit0' || code === 'Numpad0';

    if (isZoomIn) {
      event.preventDefault();
      const next = Math.min(2.0, Number((win.webContents.getZoomFactor() + 0.1).toFixed(2)));
      win.webContents.setZoomFactor(next);
    } else if (isZoomOut) {
      event.preventDefault();
      const next = Math.max(0.5, Number((win.webContents.getZoomFactor() - 0.1).toFixed(2)));
      win.webContents.setZoomFactor(next);
    } else if (isReset) {
      event.preventDefault();
      win.webContents.setZoomFactor(1.0);
    }
  });

  // حماية تلقائية ضد تجمد أو انهيار واجهة النافذة (Not Responding / Render Process Crash)
  win.webContents.on('render-process-gone', (_event, details) => {
    appLog(`⚠️ [WINDOW] Renderer process gone (${details.reason}). Reloading window safely.`);
    if (!win.isDestroyed()) {
      setTimeout(() => {
        if (!win.isDestroyed()) win.reload();
      }, 600);
    }
  });

  // تحديث عنوان شريط النافذة تلقائياً ليعكس اسم العيادة والمريض والصفحة بدقة
  win.on('page-title-updated', (_event, title) => {
    if (title && title.trim()) {
      const cleanTitle = title.trim();
      const label = 'ميدورا الدكتور عمرو';
      win.setTitle(cleanTitle.includes(label) ? cleanTitle : `[${label}] ${cleanTitle}`);
    }
  });

  // قائمة كليك يمين للحقول النصية والمدخلات لدعم القص والنسخ واللصق في كافة النوافذ
  win.webContents.on('context-menu', (_event, params) => {
    const { editFlags, isEditable, selectionText } = params;
    if (isEditable) {
      const inputMenu = Menu.buildFromTemplate([
        { label: 'تراجع', role: 'undo', enabled: editFlags.canUndo },
        { label: 'إعادة', role: 'redo', enabled: editFlags.canRedo },
        { type: 'separator' },
        { label: 'قص', role: 'cut', enabled: editFlags.canCut },
        { label: 'نسخ', role: 'copy', enabled: editFlags.canCopy },
        { label: 'لصق', role: 'paste', enabled: editFlags.canPaste },
        { label: 'حذف', role: 'delete', enabled: editFlags.canDelete },
        { type: 'separator' },
        { label: 'تحديد الكل', role: 'selectAll', enabled: editFlags.canSelectAll },
      ]);
      inputMenu.popup({ window: win });
    } else if (selectionText && selectionText.trim().length > 0) {
      const selectMenu = Menu.buildFromTemplate([
        { label: 'نسخ', role: 'copy', enabled: editFlags.canCopy },
        { label: 'تحديد الكل', role: 'selectAll', enabled: editFlags.canSelectAll },
      ]);
      selectMenu.popup({ window: win });
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // النوافذ الداخلية للمنظومة (كشف، ملف مريض، روشتة) تفتح كنوافذ ديسكتوب مستقلة بكامل الصلاحيات
    const uiPort = ProcessSupervisor.getFrontendPort();
    const isInternal =
      url.includes(`localhost:${uiPort}`) ||
      url.includes(`127.0.0.1:${uiPort}`) ||
      url.includes('localhost:3010') ||
      url.includes('127.0.0.1:3010') ||
      url.startsWith('data:') ||
      !url.startsWith('http');

    if (isInternal) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1400,
          height: 900,
          minWidth: 1000,
          minHeight: 700,
          autoHideMenuBar: true,
          icon: fs.existsSync(iconPath) ? iconPath : undefined,
          backgroundColor: '#F8FBF9',
          webPreferences: {
            preload: path.join(__dirname, '../preload/index.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false,
            spellcheck: false,
            backgroundThrottling: true,
            enableWebSQL: false,
            v8CacheOptions: 'bypassHeatCheck',
          },
        },
      };
    }

    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // الحفاظ على تركيز لوحة المفاتيح داخل الحقول وتتبع آخر نافذة كشف نشطة لربط السونار التلقائي
  const markActiveExamWindow = () => {
    try {
      if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
        if (win.webContents.getURL().includes('/dashboard/examination/')) {
          SonarWatcher.setActiveTargetWebContentsId(win.webContents.id);
        }
      }
    } catch {}
  };
  win.webContents.on('did-navigate', markActiveExamWindow);
  win.webContents.on('did-navigate-in-page', markActiveExamWindow);

  const restoreWebContentsFocus = () => {
    markActiveExamWindow();
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.focus();
    }
  };
  win.on('focus', restoreWebContentsFocus);
  win.on('restore', restoreWebContentsFocus);
  win.on('show', restoreWebContentsFocus);

  // تطبيق نفس الاختصارات ومعالج النوافذ على أي نافذة فرعية جديدة والتركيز عليها
  win.webContents.on('did-create-window', (childWin) => {
    attachWindowHelpers(childWin);
    childWin.webContents.on('dom-ready', () => {
      if (!childWin.isDestroyed()) {
        childWin.focus();
        childWin.webContents.focus();
      }
    });
    childWin.on('closed', () => {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized()) {
          mainWindow.focus();
          mainWindow.webContents.focus();
        }
      }, 30);
    });
  });
}

async function createWindow() {
  buildMenu();

  const iconPath = path.resolve(__dirname, '../../resources/icon.ico');

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    title: 'ميدورا الدكتور عمرو (Medora)',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#074C3A',
    show: true,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: true,
      enableWebSQL: false,
      v8CacheOptions: 'bypassHeatCheck',
    },
  });

  attachWindowHelpers(mainWindow);

  mainWindow.maximize();
  mainWindow.show();
  mainWindow.focus();

  const splashHtml = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <title>جاري تشغيل نظام ميدورا...</title>
      <style>
        body {
          margin: 0; padding: 0; display: flex; align-items: center; justify-content: center;
          height: 100vh; background-color: #074C3A; color: white;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif;
        }
        .container { text-align: center; }
        .spinner {
          width: 50px; height: 50px; border: 4px solid rgba(255,255,255,0.2);
          border-top: 4px solid #45DBA5; border-radius: 50%;
          animation: spin 1s linear infinite; margin: 0 auto 20px;
        }
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        h2 { font-size: 24px; margin-bottom: 8px; font-weight: 700; color: #FFFFFF; }
        p { font-size: 14px; color: #D0E5DC; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="spinner"></div>
        <h2>ميدورا الدكتور عمرو</h2>
        <p>جاري تشغيل الخدمات وقاعدة البيانات...</p>
      </div>
    </body>
    </html>
  `;
  mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(splashHtml));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await bootServicesAndLoadUrl();
}

// ─── Native IPC Handlers ───────────────────────────────────────────────────────

ipcMain.handle('app:get-mode', async () => {
  const config = ConfigManager.load();
  return config.mode;
});

ipcMain.handle('app:get-version', async () => {
  return app.getVersion();
});

ipcMain.handle('app:get-status', async () => {
  const config = ConfigManager.load();
  return {
    mode: config.mode,
    serverIp: config.serverIp,
    serverPort: config.serverPort,
  };
});

ipcMain.handle('app:get-lan-ips', async () => {
  return getLanIps();
});

ipcMain.handle('app:test-connection', async (_event, ip: string, port: number) => {
  return testConnection(ip, port);
});

ipcMain.handle('app:save-config', async (_event, newConfig) => {
  ProcessSupervisor.stopAll();
  const saved = ConfigManager.save(newConfig);
  return { success: true, config: saved };
});

ipcMain.handle('app:start-app', async () => {
  await bootServicesAndLoadUrl();
  return { success: true };
});

ipcMain.handle('app:go-to-login', async () => {
  const config = ConfigManager.load();
  if (config.mode === 'unconfigured') {
    ConfigManager.save({ mode: 'server', serverIp: '127.0.0.1', serverPort: 4010 });
  }
  await bootServicesAndLoadUrl();
  if (mainWindow && !mainWindow.isDestroyed()) {
    const uiPort = ProcessSupervisor.getFrontendPort();
    mainWindow.loadURL(`http://127.0.0.1:${uiPort}/auth/login`);
  }
  return { success: true };
});

ipcMain.handle('app:open-setup', async () => {
  if (mainWindow) {
    const setupHtmlPath = path.resolve(__dirname, '../renderer/setup.html');
    mainWindow.loadFile(setupHtmlPath);
  }
});

ipcMain.handle('app:open-new-window', async (event, urlOrPath: string, windowTitle?: string) => {
  let baseOrigin = `http://127.0.0.1:${ProcessSupervisor.getFrontendPort()}`;
  try {
    const senderUrl = event.sender.getURL();
    if (senderUrl && (senderUrl.startsWith('http://') || senderUrl.startsWith('https://'))) {
      const u = new URL(senderUrl);
      baseOrigin = u.origin;
    }
  } catch { }

  const targetUrl =
    urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')
      ? urlOrPath
      : `${baseOrigin}${urlOrPath.startsWith('/') ? '' : '/'}${urlOrPath}`;

  const iconPath = path.resolve(__dirname, '../../resources/icon.ico');
  const childWin = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: windowTitle || 'ميدورا (Medora) · الكشف الطبي وملف المريض',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#F8FBF9',
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: true,
      enableWebSQL: false,
      v8CacheOptions: 'bypassHeatCheck',
    },
  });

  attachWindowHelpers(childWin);
  if (windowTitle) {
    childWin.setTitle(windowTitle);
  }

  await childWin.loadURL(targetUrl);
  childWin.focus();
  childWin.webContents.focus();
  childWin.on('closed', () => {
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized()) {
        mainWindow.focus();
        mainWindow.webContents.focus();
      }
    }, 30);
  });
  return true;
});

ipcMain.handle('app:close-if-secondary-window', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return false;
  if (mainWindow && !mainWindow.isDestroyed() && win.id === mainWindow.id) {
    // النافذة الأساسية تبقى مفتوحة دائماً ولا تُغلق عند إنهاء الكشف
    return false;
  }
  win.close();
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.focus();
  }
  return true;
});

ipcMain.handle('dialog:select-backup-file', async () => {
  if (!mainWindow) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'اختر ملف النسخة الاحتياطية',
    filters: [{ name: 'Zip Archives', extensions: ['zip'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('print:prescription', async (event, htmlContent: string) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const printWindow = new BrowserWindow({
    show: false,
    focusable: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
  return new Promise((resolve) => {
    printWindow.webContents.print({ silent: false, printBackground: true }, (success) => {
      if (!printWindow.isDestroyed()) printWindow.close();
      setTimeout(() => {
        if (senderWin && !senderWin.isDestroyed()) {
          senderWin.focus();
          senderWin.webContents.focus();
        }
      }, 30);
      resolve(success);
    });
  });
});

ipcMain.handle('print:receipt', async (event, htmlContent: string) => {
  const senderWin = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const printWindow = new BrowserWindow({
    show: false,
    focusable: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
  return new Promise((resolve) => {
    printWindow.webContents.print({ silent: true, printBackground: true }, (success) => {
      if (!printWindow.isDestroyed()) printWindow.close();
      setTimeout(() => {
        if (senderWin && !senderWin.isDestroyed()) {
          senderWin.focus();
          senderWin.webContents.focus();
        }
      }, 30);
      resolve(success);
    });
  });
});

ipcMain.handle('print:current-window', async (event, options?: { duplexMode?: 'simplex' | 'longEdge' | 'shortEdge' }) => {
  const win = BrowserWindow.fromWebContents(event.sender) || BrowserWindow.getFocusedWindow() || mainWindow;
  if (!win || win.isDestroyed()) return false;

  return new Promise((resolve) => {
    win.webContents.print(
      {
        silent: false,
        printBackground: true,
        duplexMode: options?.duplexMode || 'simplex',
      },
      (success) => {
        setTimeout(() => {
          if (!win.isDestroyed()) {
            win.focus();
            win.webContents.focus();
          }
        }, 30);
        resolve(success);
      }
    );
  });
});

// ─── PDF Export & Direct Share Helpers (WhatsApp / Telegram / USB / Clipboard) ───

function copyFileToWindowsClipboard(filePath: string): boolean {
  try {
    if (!filePath || !fs.existsSync(filePath)) return false;
    if (process.platform === 'win32') {
      const res = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-STA',
          '-Command',
          'Add-Type -AssemblyName System.Windows.Forms; $sc = New-Object System.Collections.Specialized.StringCollection; $sc.Add($env:MEDORA_CLIP_FILE); [System.Windows.Forms.Clipboard]::SetFileDropList($sc)',
        ],
        {
          env: { ...process.env, MEDORA_CLIP_FILE: filePath },
          windowsHide: true,
          timeout: 6000,
        }
      );
      return res.status === 0;
    }
  } catch (err: any) {
    appLog(`⚠️ [PDF-CLIPBOARD] Failed copying file to clipboard: ${err?.message || err}`);
  }
  return false;
}

function normalizePhoneForWhatsApp(raw?: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '').replace(/^00/, '');
  if (!digits || digits.length < 7) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    return `2${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `20${digits}`;
  }
  return digits;
}

function getAutoPdfDirectory(): string {
  const baseDir = (() => {
    try {
      return app.getPath('downloads');
    } catch {
      try {
        return app.getPath('desktop');
      } catch {
        return app.getPath('documents');
      }
    }
  })();
  const dir = path.join(baseDir, 'Medora-PDFs');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

ipcMain.handle(
  'export:current-window-pdf',
  async (
    event,
    options?: {
      defaultFileName?: string;
      landscape?: boolean;
      autoSave?: boolean;
      openFolder?: boolean;
    }
  ) => {
    const win =
      BrowserWindow.fromWebContents(event.sender) ||
      BrowserWindow.getFocusedWindow() ||
      mainWindow;
    if (!win || win.isDestroyed()) {
      return { success: false, canceled: false, error: 'Window unavailable' };
    }

    try {
      const rawName = String(options?.defaultFileName || 'examination-sheet.pdf')
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const safeFileName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;

      const pdfBuffer = await win.webContents.printToPDF({
        printBackground: true,
        displayHeaderFooter: false,
        pageSize: 'A4',
        landscape: Boolean(options?.landscape),
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });

      let targetPath = '';

      if (options?.autoSave !== false) {
        const pdfDir = getAutoPdfDirectory();
        targetPath = path.join(pdfDir, safeFileName);
        try {
          fs.writeFileSync(targetPath, pdfBuffer);
        } catch {
          const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
          const base = safeFileName.replace(/\.pdf$/i, '');
          targetPath = path.join(pdfDir, `${base}-${stamp}.pdf`);
          fs.writeFileSync(targetPath, pdfBuffer);
        }
      } else {
        const desktopDir = (() => {
          try {
            return app.getPath('desktop');
          } catch {
            return app.getPath('documents');
          }
        })();

        const saveResult = await dialog.showSaveDialog(win, {
          title: 'حفظ ورقة الكشف كملف PDF',
          defaultPath: path.join(desktopDir, safeFileName),
          filters: [{ name: 'ملف PDF', extensions: ['pdf'] }],
        });

        if (saveResult.canceled || !saveResult.filePath) {
          return { success: false, canceled: true };
        }
        targetPath = saveResult.filePath;
        fs.writeFileSync(targetPath, pdfBuffer);
      }

      const copiedToClipboard = copyFileToWindowsClipboard(targetPath);

      if (options?.openFolder === true) {
        try {
          shell.showItemInFolder(targetPath);
        } catch {}
      }

      setTimeout(() => {
        if (!win.isDestroyed()) {
          win.focus();
          win.webContents.focus();
        }
      }, 60);

      return {
        success: true,
        canceled: false,
        filePath: targetPath,
        fileName: path.basename(targetPath),
        sizeBytes: pdfBuffer.length,
        copiedToClipboard,
      };
    } catch (err: any) {
      appLog(`❌ [PDF-EXPORT] Failed exporting PDF: ${err?.message || err}`);
      return { success: false, canceled: false, error: err?.message || String(err) };
    }
  }
);

ipcMain.handle('pdf:copy-file-to-clipboard', async (_event, filePath: string) => {
  const ok = copyFileToWindowsClipboard(filePath);
  return { success: ok };
});

ipcMain.handle('pdf:open-file', async (_event, filePath: string) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return { success: false, error: 'الملف غير موجود' };
    }
    const errMsg = await shell.openPath(filePath);
    return { success: !errMsg, error: errMsg || undefined };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle('pdf:show-in-folder', async (_event, filePath: string) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return { success: false, error: 'الملف غير موجود' };
    }
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || String(err) };
  }
});

ipcMain.handle(
  'pdf:save-copy-as',
  async (event, sourceFilePath: string, defaultFileName?: string) => {
    const win =
      BrowserWindow.fromWebContents(event.sender) ||
      BrowserWindow.getFocusedWindow() ||
      mainWindow;
    try {
      if (!sourceFilePath || !fs.existsSync(sourceFilePath)) {
        return { success: false, canceled: false, error: 'ملف الـ PDF غير موجود' };
      }
      const fallbackName = path.basename(sourceFilePath);
      const desktopDir = (() => {
        try {
          return app.getPath('desktop');
        } catch {
          return app.getPath('documents');
        }
      })();
      const dialogOpts: Electron.SaveDialogOptions = {
        title: 'حفظ نسخة من ورقة الكشف (على الفلاشة USB أو أي مجلد)',
        defaultPath: path.join(desktopDir, defaultFileName || fallbackName),
        filters: [{ name: 'ملف PDF', extensions: ['pdf'] }],
      };
      const saveResult = win && !win.isDestroyed()
        ? await dialog.showSaveDialog(win, dialogOpts)
        : await dialog.showSaveDialog(dialogOpts);

      if (saveResult.canceled || !saveResult.filePath) {
        return { success: false, canceled: true };
      }

      if (path.resolve(saveResult.filePath) !== path.resolve(sourceFilePath)) {
        fs.copyFileSync(sourceFilePath, saveResult.filePath);
      }
      try {
        shell.showItemInFolder(saveResult.filePath);
      } catch {}
      return { success: true, canceled: false, filePath: saveResult.filePath };
    } catch (err: any) {
      return { success: false, canceled: false, error: err?.message || String(err) };
    }
  }
);

ipcMain.handle(
  'pdf:share-external',
  async (
    _event,
    options: {
      channel: 'whatsapp' | 'telegram';
      filePath: string;
      phone?: string;
      message?: string;
    }
  ) => {
    try {
      const copiedToClipboard = copyFileToWindowsClipboard(options?.filePath || '');
      const cleanMsg = String(options?.message || '').trim();
      const encodedMsg = cleanMsg ? encodeURIComponent(cleanMsg) : '';

      if (options?.channel === 'whatsapp') {
        const cleanPhone = normalizePhoneForWhatsApp(options?.phone);
        if (cleanPhone) {
          const url = `https://wa.me/${cleanPhone}${encodedMsg ? `?text=${encodedMsg}` : ''}`;
          await shell.openExternal(url);
        } else {
          try {
            await shell.openExternal(
              `whatsapp://send${encodedMsg ? `?text=${encodedMsg}` : ''}`
            );
          } catch {
            await shell.openExternal('https://web.whatsapp.com');
          }
        }
        return { success: true, copiedToClipboard };
      }

      if (options?.channel === 'telegram') {
        const rawTarget = String(options?.phone || '').trim();
        if (rawTarget.startsWith('@') && rawTarget.length > 2) {
          const handle = rawTarget.slice(1).replace(/[^\w]/g, '');
          await shell.openExternal(`https://t.me/${handle}`);
        } else {
          const cleanPhone = normalizePhoneForWhatsApp(rawTarget);
          if (cleanPhone) {
            await shell.openExternal(`https://t.me/+${cleanPhone}`);
          } else {
            try {
              await shell.openExternal('tg://');
            } catch {
              await shell.openExternal('https://web.telegram.org');
            }
          }
        }
        return { success: true, copiedToClipboard };
      }

      return { success: false, copiedToClipboard, error: 'Unsupported channel' };
    } catch (err: any) {
      return { success: false, copiedToClipboard: false, error: err?.message || String(err) };
    }
  }
);

ipcMain.handle('license:get-machine-id', async () => {
  return LicenseManager.getMachineId();
});

ipcMain.handle('license:check', async () => {
  return LicenseManager.checkInstalledLicense();
});

ipcMain.handle('license:activate', async (_event, key: string) => {
  return LicenseManager.saveLicense(key);
});

// ─── Ultrasound / Sonar Folder Watcher IPC Handlers ────────────────────────────

ipcMain.handle('sonar:get-state', async () => {
  return SonarWatcher.getState();
});

ipcMain.handle('sonar:list-files', async () => {
  return SonarWatcher.refreshAndList();
});

ipcMain.handle('sonar:select-folder', async (event) => {
  const parentWin = BrowserWindow.fromWebContents(event.sender) || mainWindow || undefined;
  const current = ConfigManager.load().sonarWatchFolder;
  const dialogOptions: Electron.OpenDialogOptions = {
    title: 'اختر مجلد حفظ فيديوهات وصور جهاز السونار',
    defaultPath: current && fs.existsSync(current) ? current : undefined,
    properties: ['openDirectory', 'createDirectory'],
  };
  const result = parentWin
    ? await dialog.showOpenDialog(parentWin, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions);

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true, state: SonarWatcher.getState() };
  }

  const chosenFolder = result.filePaths[0];
  ConfigManager.save({ sonarWatchFolder: chosenFolder });
  appLog(`📡 [SONAR] Watch folder updated to: ${chosenFolder}`);
  const state = SonarWatcher.start(chosenFolder);
  return { canceled: false, state };
});

ipcMain.handle('sonar:set-folder', async (_event, folderPath: string | null) => {
  const clean = folderPath && folderPath.trim() ? folderPath.trim() : undefined;
  ConfigManager.save({ sonarWatchFolder: clean });
  appLog(`📡 [SONAR] Watch folder set to: ${clean || '(disabled)'}`);
  return SonarWatcher.start(clean || null);
});

ipcMain.handle('sonar:open-folder', async () => {
  const folder = ConfigManager.load().sonarWatchFolder;
  if (folder && fs.existsSync(folder)) {
    await shell.openPath(folder);
    return true;
  }
  return false;
});

ipcMain.handle('sonar:open-file-external', async (_event, fileName: string) => {
  const fullPath = SonarWatcher.resolveSafeFilePath(fileName);
  if (!fullPath) return false;
  await shell.openPath(fullPath);
  return true;
});

ipcMain.handle('sonar:set-auto-attach', async (_event, enabled: boolean) => {
  const next = Boolean(enabled);
  ConfigManager.save({ sonarAutoAttach: next });
  SonarWatcher.setAutoAttach(next);
  return SonarWatcher.getState();
});

ipcMain.handle('sonar:delete-files', async (_event, fileKeys: string[]) => {
  return SonarWatcher.deleteFiles(Array.isArray(fileKeys) ? fileKeys : []);
});

ipcMain.handle('sonar:cleanup-old', async (_event, olderThanDays: number) => {
  const days = Number.isFinite(Number(olderThanDays)) ? Math.max(0, Number(olderThanDays)) : 7;
  return SonarWatcher.cleanupOldFiles(days);
});

// ─── Auto-Update (GitHub Releases Silent Auto-Updater) ─────────────────────────

let isManualUpdateCheck = false;
let isMenuUpdateCheck = false;

function isVersionNewer(remoteVer?: string | null, localVer?: string | null): boolean {
  const parse = (v?: string | null) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(remoteVer);
  const b = parse(localVer);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

function broadcastUpdateEvent(channel: string, payload?: unknown) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) {
    appLog('ℹ️ [AUTO-UPDATE] Skipping auto-updater in dev mode (app.isPackaged=false).');
    return;
  }
  const appUpdateCfg = path.join(process.resourcesPath || '', 'app-update.yml');
  if (!fs.existsSync(appUpdateCfg)) {
    appLog('ℹ️ [AUTO-UPDATE] No standalone app-update.yml configured for Dr. Amr Clinic build. Skipping auto-updater.');
    return;
  }

  try {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.disableDifferentialDownload = true;
    autoUpdater.allowDowngrade = false;

    autoUpdater.on('checking-for-update', () => {
      appLog('🔄 [AUTO-UPDATE] Checking GitHub Releases for updates...');
    });

    autoUpdater.on('update-available', (info) => {
      if (!isVersionNewer(info?.version, app.getVersion())) {
        appLog(`✅ [AUTO-UPDATE] Remote v${info?.version} is not newer than current v${app.getVersion()}.`);
        isManualUpdateCheck = false;
        isMenuUpdateCheck = false;
        broadcastUpdateEvent('app:update-not-available', info);
        return;
      }
      appLog(`✨ [AUTO-UPDATE] Found new release version ${info.version}! Downloading silently in background...`);
      broadcastUpdateEvent('app:update-available', info);
    });

    autoUpdater.on('update-not-available', (info) => {
      appLog('✅ [AUTO-UPDATE] System is up to date.');
      isManualUpdateCheck = false;
      isMenuUpdateCheck = false;
      broadcastUpdateEvent('app:update-not-available', info);
    });

    autoUpdater.on('error', (err) => {
      const rawErr = String(err?.message || err || '');
      appLog(`⚠️ [AUTO-UPDATE] Update error: ${rawErr}`);
      const isCertDateError = /ERR_CERT_DATE_INVALID/i.test(rawErr);
      const friendlyHint = isCertDateError
        ? 'تاريخ أو ساعة نظام ويندوز على هذا الجهاز غير مضبوطة!\nيرجى ضبط التاريخ والوقت الصحيحين في إعدادات ويندوز (Date & Time → Sync now / Set time automatically) ثم إعادة المحاولة.'
        : 'يرجى التحقق من اتصال الإنترنت، أو التأكد من رفع ملف التحديث بصيغة صحيحة على GitHub.';
      if (isMenuUpdateCheck) {
        isMenuUpdateCheck = false;
        isManualUpdateCheck = false;
        dialog.showMessageBox({
          type: 'error',
          title: 'تعذر اكتمال تحميل التحديث',
          message: `حدث خطأ أثناء تحميل ملف التحديث الجديد من الخادم:\n${rawErr}\n\n${friendlyHint}`,
        });
      }
      broadcastUpdateEvent('app:update-error', isCertDateError ? `${rawErr} — تاريخ/ساعة ويندوز غير مضبوطة` : rawErr);
    });

    autoUpdater.on('download-progress', (progressObj) => {
      const pct = Math.round(progressObj.percent);
      appLog(`📥 [AUTO-UPDATE] Downloading: ${pct}%`);
      broadcastUpdateEvent('app:update-progress', pct);
    });

    const alertedVersions = new Set<string>();

    autoUpdater.on('update-downloaded', (info) => {
      const isManual = isManualUpdateCheck;
      isManualUpdateCheck = false;
      isMenuUpdateCheck = false;
      if (!isVersionNewer(info?.version, app.getVersion())) {
        appLog(`ℹ️ [AUTO-UPDATE] Ignoring downloaded v${info?.version} (current is already v${app.getVersion()}).`);
        autoUpdater.autoInstallOnAppQuit = false;
        broadcastUpdateEvent('app:update-not-available', info);
        return;
      }
      autoUpdater.autoInstallOnAppQuit = true;
      appLog(`🎉 [AUTO-UPDATE] Update v${info.version} downloaded!`);
      broadcastUpdateEvent('app:update-downloaded', info);

      // إذا تم إشعار المستخدم بهذا الإصدار مسبقاً في هذه الجلسة ولم يكن الفحص يدوياً، لا نعيد إزعاجه بالنافذة
      if (alertedVersions.has(info.version) && !isManual) {
        return;
      }
      alertedVersions.add(info.version);

      const showDialog = (opts: Electron.MessageBoxOptions) =>
        mainWindow && !mainWindow.isDestroyed()
          ? dialog.showMessageBox(mainWindow, opts)
          : dialog.showMessageBox(opts);

      showDialog({
        type: 'info',
        title: '✨ تم تحميل التحديث الجديد بنجاح!',
        message: `تم تحميل الإصدار الجديد (v${info.version}) وهو جاهز للتثبيت.\n\nهل ترغب في إعادة تشغيل البرنامج الآن لتطبيق التحديث فوراً؟`,
        buttons: ['تحديث وإعادة التشغيل الآن', 'لاحقاً (سيتم التثبيت عند الإغلاق)'],
        defaultId: 0,
      }).then((ret) => {
        if (ret.response === 0) {
          ProcessSupervisor.stopAll();
          autoUpdater.quitAndInstall();
        }
      });
    });

    // أول فحص بعد تشغيل البرنامج بـ 15 ثانية (بعد اكتمال إقلاع الواجهة)
    setTimeout(() => {
      autoUpdater.checkForUpdatesAndNotify().catch((e) => {
        appLog(`⚠️ [AUTO-UPDATE] Initial check failed: ${e?.message}`);
      });
    }, 15000);

    // فحص دوري كل 3 ساعات في الخلفية
    setInterval(() => {
      autoUpdater.checkForUpdatesAndNotify().catch((e) => {
        appLog(`⚠️ [AUTO-UPDATE] Periodic check failed: ${e?.message}`);
      });
    }, 3 * 60 * 60 * 1000);
  } catch (err: any) {
    appLog(`⚠️ [AUTO-UPDATE] Failed to setup autoUpdater: ${err?.message}`);
  }
}

ipcMain.handle('app:check-for-updates', async () => {
  if (!app.isPackaged) {
    return { status: 'dev', message: 'وضع التطوير المحلي - التحديث التلقائي يعمل في النسخة المثبتة Packaged فقط' };
  }
  const appUpdateCfg = path.join(process.resourcesPath || '', 'app-update.yml');
  if (!fs.existsSync(appUpdateCfg)) {
    return {
      status: 'error',
      message: 'ملف إعدادات التحديث التلقائي (app-update.yml) غير موجود في هذه النسخة.',
    };
  }
  try {
    isManualUpdateCheck = true;
    const result = await autoUpdater.checkForUpdates();
    const isUpdateAvailable = Boolean(
      result &&
        (result.isUpdateAvailable || result.downloadPromise) &&
        isVersionNewer(result.updateInfo?.version, app.getVersion())
    );
    if (!isUpdateAvailable) {
      isManualUpdateCheck = false;
      broadcastUpdateEvent('app:update-not-available', result?.updateInfo);
    }
    return {
      status: 'success',
      isUpdateAvailable,
      updateInfo: result?.updateInfo,
    };
  } catch (err: any) {
    isManualUpdateCheck = false;
    return { status: 'error', message: err?.message || String(err) };
  }
});

ipcMain.handle('app:install-update-now', async () => {
  ProcessSupervisor.stopAll();
  autoUpdater.quitAndInstall();
});

// App Lifecycle
if (gotTheLock) {
  app.whenReady().then(async () => {
    SonarWatcher.registerProtocolHandler();
    const initialCfg = ConfigManager.load();
    SonarWatcher.setAutoAttach(initialCfg.sonarAutoAttach !== false);
    if (initialCfg.sonarWatchFolder) {
      appLog(`📡 [SONAR] Starting watcher on configured folder: ${initialCfg.sonarWatchFolder}`);
      SonarWatcher.start(initialCfg.sonarWatchFolder);
    }
    await createWindow();
    setupAutoUpdater();

    // التعافي التلقائي فور استيقاظ اللابتوب من وضع السكون (Sleep/Hibernate)
    powerMonitor.on('resume', async () => {
      appLog('🌅 [POWER] System resumed from sleep/hibernate. Verifying local services...');
      const cfg = ConfigManager.load();
      if (cfg.mode !== 'client') {
        await ProcessSupervisor.recoverAfterSystemResume(projectRoot);
      }
    });
  });

  app.on('window-all-closed', () => {
    SonarWatcher.stop();
    ProcessSupervisor.stopAll();
    flushLogBuffer(true);
    if (process.platform !== 'darwin') {
      app.exit(0);
    }
  });

  app.on('before-quit', () => {
    flushLogBuffer(true);
    SonarWatcher.stop();
    ProcessSupervisor.stopAll();
  });
}
