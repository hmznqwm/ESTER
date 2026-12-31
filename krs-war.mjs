#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { C, askLine, askSecret, renderScreen, selectMenu } from './ui.mjs';

const TOAST_SELECTOR = [
  '.toast',
  '.toastr',
  '#toast-container > div',
  '.iziToast',
  '.swal2-container .swal2-popup',
  '.noty_bar',
  '.notifyjs-container > div',
  '.alert',
  '[role="alert"]'
].join(', ');

export function clearCredentials(authFile) {
  if (fs.existsSync(authFile)) fs.unlinkSync(authFile);
}

export function loadSavedCredentials(authFile) {
  try {
    if (!fs.existsSync(authFile)) return null;
    const data = JSON.parse(fs.readFileSync(authFile, 'utf8'));
    return data?.nim && data?.pin ? { nim: String(data.nim), pin: String(data.pin) } : null;
  } catch {
    return null;
  }
}

export function saveCredentials(authFile, nim, pin) {
  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  fs.writeFileSync(authFile, JSON.stringify({ nim, pin }, null, 2) + '\n', 'utf8');
}

/**
 * Play terminal bell sound (beep) to alert the user on success or completion.
 */
export async function playBeep(times = 1) {
  for (let i = 0; i < times; i++) {
    process.stdout.write('\x07');
    if (i < times - 1) await new Promise((r) => setTimeout(r, 180));
  }
}

/**
 * Ensure config has presets map and sync config.targets with activePreset.
 */
export function ensurePresets(config) {
  if (!config.presets || typeof config.presets !== 'object') {
    config.presets = { utama: Array.isArray(config.targets) ? config.targets : [] };
  }
  if (!config.activePreset || !config.presets[config.activePreset]) {
    config.activePreset = Object.keys(config.presets)[0] || 'utama';
    if (!config.presets[config.activePreset]) {
      config.presets[config.activePreset] = [];
    }
  }
  config.targets = config.presets[config.activePreset];
  return config;
}

/**
 * Sleep for base ms plus random jitter to avoid bursty rate-limit errors.
 */
export async function sleepWithJitter(delayMs, jitterMs = 0) {
  const extra = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0;
  const total = Math.max(0, delayMs + extra);
  if (total > 0) await new Promise((r) => setTimeout(r, total));
  return total;
}

function findInstalledBrowserPaths() {
  const localApp = process.env.LOCALAPPDATA || '';
  const progFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
  const progFiles86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(progFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFiles86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(progFiles86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(progFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(localApp, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          path.join(progFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
          path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
          path.join(localApp, 'Programs', 'Opera', 'opera.exe'),
          path.join(localApp, 'Vivaldi', 'Application', 'vivaldi.exe')
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave-browser'];

  if (process.platform === 'win32') {
    for (const exe of ['msedge.exe', 'chrome.exe', 'brave.exe', 'opera.exe']) {
      for (const hive of ['HKLM', 'HKCU']) {
        try {
          const out = execFileSync(
            'reg',
            ['query', `${hive}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\${exe}`, '/ve'],
            { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] }
          );
          const m = out.match(/REG_(?:SZ|EXPAND_SZ)\s+(.+)/i);
          if (m) candidates.push(m[1].trim().replace(/^"|"$/g, ''));
        } catch {
          // Ignore missing registry entry
        }
      }
    }
  }

  return [...new Set(candidates)].filter((p) => p && fs.existsSync(p));
}

/**
 * Launch a persistent browser profile across Edge, Chrome, Brave, or bundled Chromium.
 */
export async function launchBrowser(profileDir, { headless = false } = {}) {
  const extraPaths = findInstalledBrowserPaths();
  if (profileDir) {
    fs.mkdirSync(profileDir, { recursive: true });
    const winArgs = headless ? [] : ['--window-size=480,440', '--window-position=820,40'];
    const baseOpts = { headless, viewport: { width: 460, height: 360 }, args: winArgs };
    const candidates = [
      { ...baseOpts, channel: 'msedge' },
      { ...baseOpts, channel: 'chrome' },
      { ...baseOpts, channel: 'chromium' },
      ...extraPaths.map((executablePath) => ({ ...baseOpts, executablePath })),
      baseOpts
    ];
    for (const opts of candidates) {
      try {
        return await chromium.launchPersistentContext(profileDir, opts);
      } catch {
        // Try next browser channel or executable
      }
    }
    throw new Error('Browser tidak ditemukan (Edge/Chrome/Brave/Chromium). Jalankan: npx playwright install chromium');
  }

  const launchCandidates = [
    { headless },
    { headless, channel: 'msedge' },
    { headless, channel: 'chrome' },
    { headless, channel: 'chromium' },
    ...extraPaths.map((executablePath) => ({ headless, executablePath }))
  ];
  for (const opts of launchCandidates) {
    try {
      return await chromium.launch(opts);
    } catch {
      // Try next browser channel or executable
    }
  }
  throw new Error('Browser tidak ditemukan (Edge/Chrome/Brave/Chromium). Jalankan: npx playwright install chromium');
}

/**
 * Fill NIM and PIN into the SIAKAD login form (CAPTCHA is now auto-solved via OCR).
 */
export async function fillLoginCredentials(page, nim, pin) {
  if (!nim || !pin) return false;
  const userInput = page
    .locator('input:not([type="hidden"])[name*="user" i], input:not([type="hidden"])[name*="nim" i], input[type="text"]')
    .locator('visible=true')
    .first();
  const passInput = page.locator('input[type="password"]').locator('visible=true').first();

  if ((await userInput.count()) === 0 || (await passInput.count()) === 0) {
    return false;
  }
  await userInput.fill(nim);
  await passInput.fill(pin);

  const captchaInput = page
    .locator('input:not([type="hidden"])[placeholder*="Jawaban" i], input:not([type="hidden"])[name*="captcha" i]')
    .locator('visible=true')
    .first();
  if ((await captchaInput.count()) > 0) {
    await captchaInput.focus();
  }
  return true;
}

const WIN32_DEF =
  '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();' +
  '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);' +
  '[DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);' +
  '[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);';

function getTerminalHwnd() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execFileSync(
      'powershell',
      ['-NoProfile', '-Command', `Add-Type -Name W -Namespace K -MemberDefinition '${WIN32_DEF}'; [K.W]::GetForegroundWindow().ToInt64()`],
      { encoding: 'utf8', timeout: 3000 }
    ).trim();
    return /^\d+$/.test(out) && out !== '0' ? out : null;
  } catch {
    return null;
  }
}

function focusTerminalHwnd(hwnd) {
  if (process.platform !== 'win32' || !hwnd) return;
  try {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Add-Type -Name W -Namespace K -MemberDefinition '${WIN32_DEF}'; $h=[IntPtr]${hwnd}; [K.W]::BringWindowToTop($h); [K.W]::SetForegroundWindow($h)`
      ],
      { timeout: 3000 }
    );
  } catch {
    // Ignore focus errors
  }
}

function setAlwaysOnTop(hwnd, onTop) {
  if (process.platform !== 'win32' || !hwnd) return;
  const insertAfter = onTop ? -1 : -2; // HWND_TOPMOST : HWND_NOTOPMOST
  try {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Add-Type -Name W -Namespace K -MemberDefinition '${WIN32_DEF}'; [K.W]::SetWindowPos([IntPtr]${hwnd}, [IntPtr]${insertAfter}, 0, 0, 0, 0, 0x0013)`
      ],
      { timeout: 3000 }
    );
  } catch {
    // Ignore errors
  }
}

export async function setBrowserWindowBounds(context, page, bounds) {
  try {
    const cdp = await context.newCDPSession(page);
    const { windowId } = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', {
      windowId,
      bounds: { windowState: 'normal', ...bounds }
    });
    await cdp.detach().catch(() => {});
  } catch {
    // Fallback if browser target doesn't support CDP window bounds
  }
}

/**
 * Scroll the compact browser viewport directly onto the CAPTCHA area.
 */
export async function focusCaptchaView(page) {
  await page.evaluate(() => {
    const target =
      document.querySelector('img[src*="captcha" i], img[alt*="captcha" i]') ||
      document.querySelector('input[placeholder*="Jawaban" i], input:not([type="hidden"])[name*="captcha" i]');
    if (target) {
      target.scrollIntoView({ block: 'center', inline: 'center' });
    }
  });
}

/**
 * Fill the user-supplied CAPTCHA answer into the form and click login.
 */
export async function submitCaptchaAnswer(page, answer) {
  const clean = (answer || '').trim();
  if (!clean) return false;

  const captchaInput = page
    .locator('input:not([type="hidden"])[placeholder*="Jawaban" i], input:not([type="hidden"])[name*="captcha" i]')
    .locator('visible=true')
    .first();
  if ((await captchaInput.count()) === 0) return false;
  await captchaInput.fill(clean);

  const loginBtn = page
    .locator('button, input[type="submit"]')
    .filter({ hasText: /Masuk ke SIAKAD|Masuk|Login/i })
    .first();
  if ((await loginBtn.count()) > 0) {
    await loginBtn.click();
  } else {
    await captchaInput.press('Enter');
  }
  return true;
}

export function solveCaptchaExpression(text) {
  const match = String(text || '').match(/([1-9])\s*([^\d]*?)\s*([1-9])/);
  if (!match) return null;
  const a = parseInt(match[1], 10);
  const between = match[2];
  const b = parseInt(match[3], 10);

  if (/[-–—]/.test(between)) return { a, op: '-', b, answer: a - b };
  if (/[*xX×]/.test(between)) return { a, op: '*', b, answer: a * b };
  if (/[/÷:]/.test(between)) return { a, op: '/', b, answer: Math.trunc(a / b) };
  return { a, op: '+', b, answer: a + b };
}

function runOcrWorker(rawBuffer) {
  const script = `
    import { DdddOcr, MODEL_TYPE } from 'ddddocr-node';
    import sharp from 'sharp';
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const raw = Buffer.from(Buffer.concat(chunks).toString(), 'base64');
    const clean = await sharp(raw).grayscale().resize({ width: 300 }).normalize().threshold(140).png().toBuffer();
    const ocr = new DdddOcr();
    const modes = [MODEL_TYPE?.OCR, MODEL_TYPE?.OCR_BETA, MODEL_TYPE?.OCR_NEW]
      .filter((m, i, a) => m !== undefined && a.indexOf(m) === i);
    const texts = [];
    for (const m of (modes.length ? modes : [undefined])) {
      if (m !== undefined && typeof ocr.setOcrMode === 'function') ocr.setOcrMode(m);
      texts.push(await ocr.classification(clean));
    }
    process.stdout.write(JSON.stringify({ texts }));
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      cwd: path.dirname(fileURLToPath(import.meta.url)),
      stdio: ['pipe', 'pipe', 'pipe']
    });
    let out = '';
    let errOut = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { errOut += d; });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        const detail = errOut.trim().split(/\r?\n/).slice(-3).join(' | ');
        return reject(new Error(`OCR worker exit ${code}${detail ? `: ${detail}` : ''}`));
      }
      try {
        resolve(JSON.parse(out).texts || []);
      } catch (e) {
        reject(e);
      }
    });
    child.stdin.end(rawBuffer.toString('base64'));
  });
}

/**
 * [BARU] Ambil gambar CAPTCHA dari DOM via canvas, preprocess dengan sharp,
 * baca dengan OCR ddddocr-node di background, lalu hitung operasi (+, -, *, /) dua angka (1-9).
 */
export async function autoSolveCaptcha(page) {
  const imgLocator = page
    .locator('img[src*="captcha" i], img[alt*="captcha" i]')
    .locator('visible=true')
    .first();

  try {
    await imgLocator.waitFor({ state: 'visible', timeout: 8000 });
  } catch {
    console.log(`${C.yellow}[OCR] Gambar CAPTCHA tidak ditemukan di halaman.${C.reset}`);
    return null;
  }

  try {
    const loaded = await imgLocator.evaluate(
      (img) =>
        (img.complete && img.naturalWidth > 0) ||
        new Promise((res) => {
          img.addEventListener('load', () => res(true), { once: true });
          img.addEventListener('error', () => res(false), { once: true });
          setTimeout(() => res(false), 5000);
        })
    );
    if (!loaded) {
      console.log(`${C.yellow}[OCR] Gambar CAPTCHA gagal termuat.${C.reset}`);
      return null;
    }

    const dataUrl = await imgLocator.evaluate((img) => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width;
      c.height = img.naturalHeight || img.height;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      return c.toDataURL('image/png');
    });
    const rawBuffer = Buffer.from(dataUrl.split(',')[1] || '', 'base64');
    const texts = await runOcrWorker(rawBuffer);

    for (const text of texts) {
      const solved = solveCaptchaExpression(text);
      if (solved) return String(solved.answer);
    }

    console.log(`${C.yellow}[OCR] Gagal mengekstrak ekspresi dari: ${texts[texts.length - 1] || ''}${C.reset}`);
    return null;
  } catch (err) {
    console.log(`${C.yellow}[OCR] Error saat membaca CAPTCHA: ${err.message}${C.reset}`);
    return null;
  }
}

/**
 * Check if the page has reached the authenticated SIAKAD dashboard or KRS page.
 */
export async function isLoggedInDashboard(page) {
  try {
    const count = await page
      .locator('a, button, span, div')
      .filter({ hasText: /Pemrograman KRS|Mahasiswa Aktif|Matakuliah yang Diambil/i })
      .count();
    return count > 0;
  } catch {
    return false;
  }
}

/**
 * Extract student name and NIM from the authenticated SIAKAD page.
 */
export async function scrapeStudentInfo(page) {
  await page.waitForLoadState('load').catch(() => {});
  return page.evaluate(() => {
    const sources = [document.body?.innerText || '', document.body?.textContent || ''];
    let nama = '';
    let nim = '';

    for (const txt of sources) {
      const salamMatch = txt.match(/Salam,\s*([^\r\n]{2,60})/i);
      if (salamMatch) {
        nama = salamMatch[1].trim();
        break;
      }
    }

    if (!nama) {
      const cells = Array.from(document.querySelectorAll('td, th'));
      for (let i = 0; i < cells.length - 1; i++) {
        if (/Nama Mahasiswa/i.test(cells[i].textContent || '')) {
          nama = (cells[i + 1].textContent || '').trim();
          break;
        }
      }
    }

    for (const txt of sources) {
      const nimMatch = txt.match(/\bNIM\s*[:>]?\s*(\d{8,14})\b/i) || txt.match(/\b(\d{10,14})\b/);
      if (nimMatch) {
        nim = nimMatch[1];
        break;
      }
    }

    if (!nama && nim) {
      const sideText = (document.querySelector('aside, .sidebar, .user-panel')?.textContent || '').trim();
      const lines = sideText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const nimIdx = lines.findIndex((l) => l.includes(nim));
      if (nimIdx > 0) {
        nama = lines.slice(0, nimIdx).filter((l) => !/Siakad/i.test(l)).join(' ').trim();
      }
    }

    return { nama: nama || '-', nim: nim || '-' };
  });
}

/**
 * Show a red terminal spinner while waiting for login + CAPTCHA, then tick [✓] on dashboard.
 */
export async function waitForLoginWithSpinner(page) {
  const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let idx = 0;
  const spinner = setInterval(() => {
    process.stdout.write(
      `\r${C.green}${frames[idx % frames.length]}${C.reset} Menunggu login SIAKAD (memproses CAPTCHA & masuk)... `
    );
    idx++;
  }, 120);

  try {
    while (!(await isLoggedInDashboard(page))) {
      await new Promise((r) => setTimeout(r, 400));
    }
    clearInterval(spinner);
    process.stdout.write(`\r${C.green}[✓]${C.reset} Login berhasil! Membaca data mahasiswa...              \n`);
  } catch (err) {
    clearInterval(spinner);
    process.stdout.write('\n');
    throw err;
  }
}

/**
 * Classify a visible toast element as success (green) or full/error (red).
 */
export function classifyToast(text = '', className = '', bgColor = '') {
  const t = text.toLowerCase();
  const c = className.toLowerCase();

  if (/penuh|full|gagal|error|bentrok|melebihi|sudah diambil|kuota habis|tidak tersedia/.test(t)) {
    return 'full_or_error';
  }
  if (/danger|error|toast-error|alert-danger|iziToast-color-red/i.test(c)) {
    return 'full_or_error';
  }
  if (/berhasil|sukses|success|ditambahkan|tersimpan/.test(t)) {
    return 'success';
  }
  if (/success|toast-success|alert-success|iziToast-color-green/i.test(c)) {
    return 'success';
  }

  // Fallback: check RGB channel dominance (green vs red)
  const m = bgColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (m) {
    const [, r, g, b] = m.map(Number);
    if (g > r + 25 && g > b + 15) return 'success';
    if (r > g + 25 && r > b + 15) return 'full_or_error';
  }
  return 'unknown';
}

/**
 * Wait briefly for a new/updated toast notification after clicking Add.
 */
export async function waitForToastResult(page, prevTexts, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const toasts = await page.locator(TOAST_SELECTOR).evaluateAll((els) =>
      els
        .filter((el) => {
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
        })
        .map((el) => ({
          text: (el.innerText || '').trim(),
          className: el.className || '',
          bgColor: window.getComputedStyle(el).backgroundColor || ''
        }))
    );

    for (const item of toasts) {
      if (!item.text || prevTexts.has(item.text)) continue;
      const status = classifyToast(item.text, item.className, item.bgColor);
      if (status !== 'unknown') {
        return { status, message: item.text };
      }
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return { status: 'unknown', message: 'Tidak ada pop-up status yang terdeteksi.' };
}

/**
 * Find the active course selection scope (open modal if present, otherwise full page).
 */
async function getSelectionScope(page) {
  const modal = page.locator('.modal.show, .modal[style*="display: block"], [role="dialog"]:visible').first();
  if ((await modal.count()) > 0 && (await modal.isVisible())) {
    return modal;
  }
  return page;
}

/**
 * Filter by search box if available, locate the row matching kode + kelas, and click its Add button.
 */
export async function pickAndAddCourse(page, kode, kelas, toastTimeoutMs = 5000) {
  const scope = await getSelectionScope(page);
  const searchInput = scope
    .locator('input[type="search"], input[placeholder*="cari" i], input[placeholder*="search" i]')
    .first();

  const hasSearch = (await searchInput.count()) > 0 && (await searchInput.isVisible());
  if (hasSearch) {
    await searchInput.fill(kode);
    await new Promise((r) => setTimeout(r, 250));
  }

  // Snapshot existing visible toast texts so we only react to the new pop-up
  const prevTexts = new Set(
    await page.locator(TOAST_SELECTOR).evaluateAll((els) =>
      els.map((el) => (el.innerText || '').trim()).filter(Boolean)
    )
  );

  const rowIndex = await scope.locator('table tr').evaluateAll(
    (rows, { targetKode, targetKelas }) => {
      const kUp = targetKode.trim().toUpperCase();
      const cUp = targetKelas.trim().toUpperCase();
      for (let i = 0; i < rows.length; i++) {
        const cells = Array.from(rows[i].querySelectorAll('td'));
        if (cells.length === 0) continue;
        const rowText = (rows[i].innerText || '').toUpperCase();
        if (!rowText.includes(kUp)) continue;
        const hasClassCell = cells.some((td) => (td.innerText || '').trim().toUpperCase() === cUp);
        if (hasClassCell) return i;
      }
      return -1;
    },
    { targetKode: kode, targetKelas: kelas }
  );

  if (rowIndex === -1) {
    return { status: 'not_found', message: `Baris ${kode} kelas ${kelas} tidak ditemukan.` };
  }

  const row = scope.locator('table tr').nth(rowIndex);
  await row.scrollIntoViewIfNeeded();

  let addBtn = row
    .locator('button, a.btn, input[type="button"], input[type="submit"]')
    .filter({ hasText: /tambah|pilih|ambil|\+/i })
    .last();

  if ((await addBtn.count()) === 0) {
    addBtn = row.locator('button, a.btn, input[type="button"], input[type="submit"]').last();
  }
  if ((await addBtn.count()) === 0) {
    return { status: 'no_button', message: `Tombol Tambah/Pilih tidak ada di baris ${kode} ${kelas}.` };
  }

  await addBtn.click();
  return waitForToastResult(page, prevTexts, toastTimeoutMs);
}

/**
 * Collect course codes already present in the "Matakuliah yang Diambil" table (outside modal).
 */
export async function getTakenCourseCodes(page) {
  const codes = await page.evaluate(() => {
    const taken = [];
    const tables = Array.from(document.querySelectorAll('table'));
    for (const tbl of tables) {
      if (tbl.closest('.modal, [role="dialog"]')) continue;
      for (const tr of tbl.querySelectorAll('tbody tr, tr')) {
        const tds = tr.querySelectorAll('td');
        if (tds.length < 2) continue;
        const codeText = (tds[1].innerText || '').trim().toUpperCase();
        if (/^[A-Z0-9]{6,15}$/.test(codeText)) {
          taken.push(codeText);
        }
      }
    }
    return taken;
  });
  return new Set(codes);
}

/**
 * Wait until a target HH:MM:SS (Asia/Jakarta) time with a live terminal countdown.
 */
export async function waitUntilTargetTime(timeStr) {
  const m = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return false;
  const [, hh, mm, ss = '0'] = m;
  const now = new Date();
  const wibNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
  const diffOffset = now.getTime() - wibNow.getTime();

  const targetWib = new Date(wibNow);
  targetWib.setHours(Number(hh), Number(mm), Number(ss), 0);
  if (targetWib.getTime() <= wibNow.getTime()) {
    return true;
  }
  const targetUtcMs = targetWib.getTime() + diffOffset;

  while (Date.now() < targetUtcMs) {
    const remSec = Math.ceil((targetUtcMs - Date.now()) / 1000);
    const h = String(Math.floor(remSec / 3600)).padStart(2, '0');
    const min = String(Math.floor((remSec % 3600) / 60)).padStart(2, '0');
    const sec = String(remSec % 60).padStart(2, '0');
    process.stdout.write(`\r${C.green}⏳${C.reset} Standby war pukul ${hh.padStart(2, '0')}:${mm}:${ss.padStart(2, '0')} WIB (sisa ${h}:${min}:${sec})... `);
    await new Promise((r) => setTimeout(r, 250));
  }
  process.stdout.write(`\r${C.green}[✓]${C.reset} Waktu war tiba! Memulai eksekusi...                      \n`);
  return true;
}

/**
 * Navigate to Pemrograman KRS and open the course selection modal if needed.
 */
export async function ensureKrsSelectionReady(page) {
  const krsMenu = page.locator('a, button').filter({ hasText: /Pemrograman KRS/i }).first();
  if ((await krsMenu.count()) > 0 && (await krsMenu.isVisible())) {
    const alreadyInKrs = await page.locator('text=/Matakuliah yang Diambil/i').count();
    if (alreadyInKrs === 0) {
      await krsMenu.click();
      await page.waitForLoadState('domcontentloaded');
    }
  }

  const openAddBtn = page
    .locator('button, a.btn')
    .filter({ hasText: /tambah(kan)?\s*(matakuliah|matkul|matapelajaran|krs)?/i })
    .first();

  const modalVisible = await page
    .locator('.modal.show, .modal[style*="display: block"], [role="dialog"]:visible')
    .count();

  if (modalVisible === 0 && (await openAddBtn.count()) > 0 && (await openAddBtn.isVisible())) {
    await openAddBtn.click();
    await new Promise((r) => setTimeout(r, 400));
  }
}

export async function runWarLoop(page, config) {
  const maxRounds = Math.max(1, (config.retryRounds ?? 3) + 1);
  let remaining = [...config.targets];
  const summary = { success: [], skipped: [], failed: [] };
  const lastReasons = new Map();

  for (let round = 1; round <= maxRounds && remaining.length > 0; round++) {
    if (round > 1) {
      const backoff = Math.min(8000, (config.delayMs ?? 1500) * round);
      console.log(`\n${C.yellow}[RETRY ${round - 1}/${maxRounds - 1}]${C.reset} Menunggu ${backoff} ms sebelum cek ulang ${remaining.length} target...`);
      await sleepWithJitter(backoff, 300);
    }

    await ensureKrsSelectionReady(page);
    const takenCodes = await getTakenCourseCodes(page);
    const nextRemaining = [];

    for (const target of remaining) {
      if (takenCodes.has(target.kode.toUpperCase())) {
        console.log(`${C.green}[✓]${C.reset} ${target.kode} sudah diambil, dilewati.`);
        summary.skipped.push(target.kode);
        continue;
      }

      const classes = Array.isArray(target.kelas) ? target.kelas : [target.kelas];
      let added = false;

      for (const kls of classes) {
        console.log(`${C.green}[TRY]${C.reset} ${target.kode} | Kelas ${kls}`);
        const res = await pickAndAddCourse(page, target.kode, kls, config.toastTimeoutMs ?? 5000);

        if (res.status === 'success') {
          console.log(`  ${C.green}[✓]${C.reset} ${res.message}`);
          summary.success.push({ kode: target.kode, kelas: kls, message: res.message });
          await playBeep(1);
          added = true;
          break;
        }

        lastReasons.set(target.kode, `Kelas ${kls}: ${res.message}`);
        console.log(`  ${C.yellow}[SKIP]${C.reset} (${res.status}) ${res.message}`);
        await sleepWithJitter(Math.min(config.delayMs ?? 1500, 800), 150);
      }

      if (!added) {
        nextRemaining.push(target);
      }

      await sleepWithJitter(config.delayMs ?? 1500, config.jitterMs ?? 300);
    }

    remaining = nextRemaining;
  }

  summary.failed = remaining.map((t) => ({
    kode: t.kode,
    kelas: t.kelas,
    reason: lastReasons.get(t.kode) || 'Gagal / penuh'
  }));

  const reportLines = [
    '=== LAPORAN WAR KRS ===',
    `Berhasil (${summary.success.length}):`,
    ...(summary.success.length
      ? summary.success.map((s) => `  [✓] ${s.kode} (Kelas ${s.kelas}) - ${s.message}`)
      : ['  (tidak ada)']),
    `Sudah Diambil (${summary.skipped.length}):`,
    ...(summary.skipped.length ? summary.skipped.map((k) => `  [•] ${k}`) : ['  (tidak ada)']),
    `Gagal / Penuh (${summary.failed.length}):`,
    ...(summary.failed.length
      ? summary.failed.map(
          (f) => `  [✗] ${f.kode} (Kelas ${Array.isArray(f.kelas) ? f.kelas.join('/') : f.kelas}) - ${f.reason}`
        )
      : ['  (tidak ada)'])
  ];

  const reportPath = fileURLToPath(new URL('./last-report.txt', import.meta.url));
  fs.writeFileSync(reportPath, reportLines.join('\n') + '\n', 'utf8');

  console.log(`\n${C.green}=== LAPORAN WAR KRS ===${C.reset}`);
  console.log(`${C.green}Berhasil (${summary.success.length}):${C.reset}`);
  summary.success.forEach((s) => console.log(`  ${C.green}[✓]${C.reset} ${s.kode} (Kelas ${s.kelas}) - ${s.message}`));
  if (summary.skipped.length > 0) {
    console.log(`${C.dim}Sudah Diambil (${summary.skipped.length}):${C.reset}`);
    summary.skipped.forEach((k) => console.log(`  ${C.dim}[•]${C.reset} ${k}`));
  }
  console.log(`${C.red}Gagal / Penuh (${summary.failed.length}):${C.reset}`);
  if (summary.failed.length === 0) {
    console.log(`  ${C.dim}(tidak ada)${C.reset}`);
  } else {
    summary.failed.forEach((f) =>
      console.log(
        `  ${C.red}[✗]${C.reset} ${f.kode} (Kelas ${Array.isArray(f.kelas) ? f.kelas.join('/') : f.kelas}) - ${f.reason}`
      )
    );
  }
  console.log(`${C.dim}Laporan tersimpan di last-report.txt${C.reset}`);
  await playBeep(2);
  return summary;
}

/**
 * Parse a single "KODE, KELAS" (or "KODE KELAS", with "/" for fallback classes) line.
 * Example: "24060511D13, A/B" -> { kode: "24060511D13", kelas: ["A", "B"] }
 */
export function parseCourseLine(line) {
  const clean = (line || '').trim();
  if (!clean) return null;

  const parts = clean.includes(',')
    ? clean.split(',').map((s) => s.trim()).filter(Boolean)
    : clean.split(/\s+/).map((s) => s.trim()).filter(Boolean);

  if (parts.length < 2) return null;

  const kode = parts[0].toUpperCase();
  const kelas = parts
    .slice(1)
    .join('/')
    .split(/[/,\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  return kelas.length > 0 ? { kode, kelas } : null;
}

async function editTargetsInteractive(config, configPath) {
  console.log(
    `\n${C.green}Input Target Matakuliah${C.reset} (format: ${C.white}KODE, KELAS${C.reset} | tekan ${C.white}ENTER${C.reset} kosong untuk kembali)`
  );
  while (true) {
    const line = await askLine(`${C.green}Kode, Kelas${C.reset} (contoh 24060511D13, A/B): `);
    if (!line) break;

    const entry = parseCourseLine(line);
    if (!entry) {
      console.log(`${C.yellow}Format salah. Gunakan: KODE, KELAS (contoh 24060511D13, A)${C.reset}`);
      continue;
    }

    config.targets.push(entry);
    config.presets[config.activePreset] = config.targets;
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
    console.log(`${C.green}[✓] Tersimpan:${C.reset} ${entry.kode} (${entry.kelas.join('/')})`);
  }
}

async function managePresetsInteractive(config, configPath, state, onRender) {
  const names = Object.keys(config.presets);
  const choice = await selectMenu(
    [
      ...names.map((n) => ({
        label: `${n === config.activePreset ? '[Aktif] ' : ''}${n} (${config.presets[n].length} target)`,
        value: `use:${n}`
      })),
      { label: '+ Buat Preset Baru', value: 'new' },
      { label: 'Kembali', value: 'back' }
    ],
    onRender
  );

  if (choice === 'back') return;
  if (choice === 'new') {
    const name = await askLine(`\n${C.green}Nama preset baru${C.reset} (contoh cadangan): `);
    const clean = name.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    if (!clean) return;
    if (!config.presets[clean]) config.presets[clean] = [];
    config.activePreset = clean;
  } else if (choice.startsWith('use:')) {
    config.activePreset = choice.slice(4);
  }

  ensurePresets(config);
  state.activePreset = config.activePreset;
  state.targets = config.targets;
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

/**
 * Remove one target by 1-based index or clear all targets, keeping activePreset in sync.
 */
export function deleteTargetFromConfig(config, ans) {
  const clean = (ans || '').trim();
  if (!clean) return false;

  if (clean.toLowerCase() === 'semua') {
    config.targets = [];
  } else {
    const idx = Number.parseInt(clean, 10) - 1;
    if (Number.isNaN(idx) || idx < 0 || idx >= config.targets.length) {
      return false;
    }
    config.targets.splice(idx, 1);
  }
  if (config.presets && config.activePreset) {
    config.presets[config.activePreset] = config.targets;
  }
  return true;
}

async function deleteTargetsInteractive(config, configPath) {
  if (config.targets.length === 0) {
    console.log(`\n${C.yellow}Daftar target masih kosong.${C.reset}`);
    return;
  }
  const ans = await askLine(
    `\n${C.green}Hapus nomor${C.reset} (1-${config.targets.length}), ketik ${C.white}semua${C.reset}, atau ENTER batal: `
  );
  if (!ans) return;

  if (!deleteTargetFromConfig(config, ans)) {
    console.log(`${C.yellow}Nomor tidak valid.${C.reset}`);
    return;
  }
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

async function editSettingsInteractive(config, configPath) {
  console.log(`\n${C.green}Pengaturan Jeda & Retry${C.reset} (kosongkan untuk tidak mengubah)`);
  const d = await askLine(`${C.green}Jeda antar matkul ms${C.reset} (saat ini ${config.delayMs ?? 1500}): `);
  const t = await askLine(`${C.green}Timeout pop-up/lag ms${C.reset} (saat ini ${config.toastTimeoutMs ?? 5000}): `);
  const r = await askLine(`${C.green}Jumlah putaran retry${C.reset} (saat ini ${config.retryRounds ?? 3}): `);

  if (d && !Number.isNaN(Number(d))) config.delayMs = Math.max(0, Number(d));
  if (t && !Number.isNaN(Number(t))) config.toastTimeoutMs = Math.max(1000, Number(t));
  if (r && !Number.isNaN(Number(r))) config.retryRounds = Math.max(0, Number(r));

  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

async function main() {
  const configPath = fileURLToPath(new URL('./config.json', import.meta.url));
  const config = ensurePresets(JSON.parse(fs.readFileSync(configPath, 'utf8')));
  const authDir = path.join(path.dirname(configPath), '.auth');
  const profileDir = path.join(authDir, 'browser-profile');
  const authFile = path.join(authDir, 'credentials.json');

  let savedCreds = loadSavedCredentials(authFile);

  const state = {
    loggedIn: false,
    nama: '',
    nim: savedCreds?.nim || '',
    activePreset: config.activePreset,
    targets: config.targets || [],
    delayMs: config.delayMs ?? 1500,
    jitterMs: config.jitterMs ?? 300,
    toastTimeoutMs: config.toastTimeoutMs ?? 5000,
    retryRounds: config.retryRounds ?? 3
  };

  let context = null;
  let page = null;
  let savedStorageState = null;
  let lastNim = savedCreds?.nim || '';
  let lastPin = savedCreds?.pin || '';

  async function ensureLoggedIn(targetPage, nim, pin) {
    if (await isLoggedInDashboard(targetPage)) return false;
    if (nim && pin) {
      await fillLoginCredentials(targetPage, nim, pin);
    }
    await focusCaptchaView(targetPage);

    let captchaAns = await autoSolveCaptcha(targetPage);
    if (!captchaAns) {
      console.log(`${C.yellow}OCR gagal, silakan isi manual di terminal.${C.reset}`);
      captchaAns = await askLine(`${C.green}Jawaban CAPTCHA${C.reset} (isi manual): `);
    }
    if (captchaAns) {
      await submitCaptchaAnswer(targetPage, captchaAns);
    }
    await waitForLoginWithSpinner(targetPage);
    return true;
  }

  while (true) {
    savedCreds = loadSavedCredentials(authFile);
    state.activePreset = config.activePreset;
    state.targets = config.targets;
    state.delayMs = config.delayMs ?? 1500;
    state.toastTimeoutMs = config.toastTimeoutMs ?? 5000;
    state.retryRounds = config.retryRounds ?? 3;

    const menuItems = [
      {
        label: state.loggedIn
          ? 'Login Ulang SIAKAD'
          : savedCreds
            ? `Login SIAKAD (${savedCreds.nim})`
            : 'Login SIAKAD',
        value: 'login'
      },
      { label: `Masukkan Kode Matakuliah (${state.targets.length} target)`, value: 'targets' },
      { label: 'Hapus Target Matakuliah', value: 'delete_target' },
      { label: `Preset Paket (${state.activePreset})`, value: 'presets' },
      { label: 'Atur Jeda & Retry', value: 'settings' },
      { label: 'Mulai War KRS', value: 'war' },
      ...(state.loggedIn || savedCreds ? [{ label: 'Logout (Hapus Sesi & Riwayat)', value: 'logout' }] : []),
      { label: 'Keluar', value: 'exit' }
    ];

    const action = await selectMenu(menuItems, () => renderScreen(state));

    if (action === 'exit') {
      if (context) await context.close().catch(() => {});
      process.stdout.write(`\x1b[?25h\n${C.green}[✓]${C.reset} Keluar dari ESTER.\n`);
      process.exit(0);
    }

    if (action === 'targets') {
      await editTargetsInteractive(config, configPath);
      continue;
    }

    if (action === 'delete_target') {
      await deleteTargetsInteractive(config, configPath);
      continue;
    }

    if (action === 'logout') {
      clearCredentials(authFile);
      if (context) {
        await context.clearCookies().catch(() => {});
        await context.close().catch(() => {});
        context = null;
        page = null;
      } else if (fs.existsSync(profileDir)) {
        const tmp = await launchBrowser(profileDir, { headless: true }).catch(() => null);
        if (tmp) {
          await tmp.clearCookies().catch(() => {});
          await tmp.close().catch(() => {});
        }
      }
      savedStorageState = null;
      lastNim = '';
      lastPin = '';
      state.loggedIn = false;
      state.nama = '';
      state.nim = '';
      console.log(`\n${C.green}[✓]${C.reset} Logout berhasil, riwayat login & cookie sesi dihapus.`);
      await askLine('Tekan ENTER untuk kembali ke menu... ');
      continue;
    }

    if (action === 'login') {
      let nimInput = savedCreds?.nim || '';
      let pinInput = savedCreds?.pin || '';

      if (nimInput && pinInput) {
        console.log(`\n${C.green}[✓]${C.reset} Memakai riwayat login tersimpan (${nimInput}).`);
      } else {
        nimInput = await askLine(`\n${C.green}NIM${C.reset}: `);
        pinInput = nimInput ? await askSecret(`${C.green}PIN / Kode Akses${C.reset}: `) : '';
        if (nimInput && pinInput) {
          const saveAns = await askLine(`${C.green}Simpan NIM & PIN di .auth/credentials.json?${C.reset} (y/n): `);
          if (/^y/i.test(saveAns)) {
            saveCredentials(authFile, nimInput, pinInput);
          }
        }
      }

      if (nimInput && pinInput) {
        lastNim = nimInput;
        lastPin = pinInput;
      }

      if (context) {
        await context.close().catch(() => {});
        context = null;
        page = null;
      }
      context = await launchBrowser(profileDir, { headless: true });
      page = context.pages()[0] || (await context.newPage());
      page.on('dialog', async (dialog) => {
        await dialog.accept().catch(() => {});
      });
      await page.setViewportSize({ width: 460, height: 340 }).catch(() => {});
      await page.goto(config.url, { waitUntil: 'load' }).catch(() => {});
      const didLogin = await ensureLoggedIn(page, nimInput, pinInput);
      if (!didLogin) {
        console.log(`${C.green}[✓]${C.reset} Sesi browser masih aktif, langsung masuk.`);
      }
      const info = await scrapeStudentInfo(page);
      savedStorageState = await context.storageState();
      await context.close().catch(() => {});
      context = null;
      page = null;
      state.loggedIn = true;
      state.nama = info.nama;
      state.nim = info.nim;
      continue;
    }

    if (action === 'presets') {
      await managePresetsInteractive(config, configPath, state, () => renderScreen(state));
      continue;
    }

    if (action === 'settings') {
      await editSettingsInteractive(config, configPath);
      continue;
    }

    if (action === 'war') {
      if (!state.loggedIn) {
        console.log(`\n${C.yellow}Login SIAKAD terlebih dahulu lewat menu Login SIAKAD.${C.reset}`);
        await askLine('Tekan ENTER untuk kembali ke menu... ');
        continue;
      }
      if (config.targets.length === 0) {
        console.log(`\n${C.yellow}Daftar kode matakuliah masih kosong.${C.reset}`);
        await askLine('Tekan ENTER untuk kembali ke menu... ');
        continue;
      }
      const startTime = await askLine(
        `\n${C.green}Jam mulai war${C.reset} (HH:MM:SS WIB, atau ENTER langsung mulai): `
      );
      if (startTime) {
        await waitUntilTargetTime(startTime);
      }
      if (!context || !page || page.isClosed()) {
        if (context) await context.close().catch(() => {});
        context = await launchBrowser(profileDir, { headless: false });
        if (savedStorageState?.cookies?.length) {
          await context.addCookies(savedStorageState.cookies).catch(() => {});
        }
        page = context.pages()[0] || (await context.newPage());
        page.on('dialog', async (dialog) => {
          await dialog.accept().catch(() => {});
        });
        await page.goto(config.url, { waitUntil: 'domcontentloaded' });
        await ensureLoggedIn(page, lastNim || savedCreds?.nim || '', lastPin || savedCreds?.pin || '');
        savedStorageState = await context.storageState().catch(() => savedStorageState);
      } else if (startTime) {
        await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
      }
      await setBrowserWindowBounds(context, page, { left: 180, top: 40, width: 1120, height: 780, windowState: 'normal' });
      await page.bringToFront().catch(() => {});
      await page.setViewportSize({ width: 1100, height: 740 }).catch(() => {});
      await runWarLoop(page, config);
      await askLine('\nWar selesai. Tekan ENTER untuk kembali ke menu... ');
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`${C.red}[ERROR]${C.reset}`, err.message);
    process.exitCode = 1;
  });
}