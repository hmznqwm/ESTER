import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  classifyToast,
  clearCredentials,
  deleteTargetFromConfig,
  ensureKrsSelectionReady,
  ensurePresets,
  fillLoginCredentials,
  getTakenCourseCodes,
  isLoggedInDashboard,
  launchBrowser,
  loadSavedCredentials,
  parseCourseLine,
  pickAndAddCourse,
  saveCredentials,
  scrapeStudentInfo,
  solveCaptchaExpression,
  submitCaptchaAnswer
} from './krs-war.mjs';

// 1. Unit checks for toast classification
assert.equal(classifyToast('Matakuliah berhasil ditambahkan', 'toast toast-success', ''), 'success');
assert.equal(classifyToast('Kuota kelas penuh!', 'toast toast-error', ''), 'full_or_error');
assert.equal(classifyToast('Info', '', 'rgb(40, 167, 69)'), 'success');
assert.equal(classifyToast('Info', '', 'rgb(220, 53, 69)'), 'full_or_error');

assert.deepEqual(parseCourseLine('24060511D13, A'), {
  kode: '24060511D13',
  kelas: ['A']
});
assert.deepEqual(parseCourseLine('24060511D13, A/B'), {
  kode: '24060511D13',
  kelas: ['A', 'B']
});
assert.equal(parseCourseLine('24060511D13'), null);

const cfgTest = ensurePresets({ targets: [{ kode: '24060511D13', kelas: ['A'] }] });
assert.equal(cfgTest.activePreset, 'utama');
assert.equal(cfgTest.presets.utama.length, 1);
assert.equal(deleteTargetFromConfig(cfgTest, 'semua'), true);
ensurePresets(cfgTest);
assert.equal(cfgTest.targets.length, 0);
assert.equal(cfgTest.presets.utama.length, 0);

const tmpAuth = path.join(os.tmpdir(), `krsakti-auth-${Date.now()}`, 'credentials.json');
saveCredentials(tmpAuth, '250605110268', '123456');
assert.deepEqual(loadSavedCredentials(tmpAuth), { nim: '250605110268', pin: '123456' });
clearCredentials(tmpAuth);
assert.equal(loadSavedCredentials(tmpAuth), null);
fs.rmSync(path.dirname(tmpAuth), { recursive: true, force: true });

// 2. End-to-end check against a local mock SIAKAD Pemrograman KRS page
const mockHtml = `<!doctype html>
<html>
<head>
  <style>
    #toast-container { position: fixed; top: 12px; right: 12px; }
    .toast-success { background: rgb(40, 167, 69); color: #fff; padding: 8px 12px; }
    .toast-error { background: rgb(220, 53, 69); color: #fff; padding: 8px 12px; }
    .modal { display: none; }
    .modal.show { display: block; }
  </style>
</head>
<body>
  <button id="open-btn" onclick="document.getElementById('krs-modal').classList.add('show')">Tambah Matakuliah</button>
  <div id="krs-modal" class="modal">
    <input type="search" id="search" placeholder="Cari kode..." oninput="filterRows()" />
    <table>
      <tbody>
        <tr><td>24060511D13</td><td>NUMERICAL METHODS</td><td>A</td><td><button onclick="showToast('error', 'Kelas A sudah penuh!')">Tambah</button></td></tr>
        <tr><td>24060511D13</td><td>NUMERICAL METHODS</td><td>B</td><td><button onclick="showToast('success', 'Berhasil menambahkan matakuliah')">Tambah</button></td></tr>
      </tbody>
    </table>
  </div>
  <div id="toast-container"></div>
  <script>
    function filterRows() {
      const q = document.getElementById('search').value.toUpperCase();
      document.querySelectorAll('tbody tr').forEach((tr) => {
        tr.style.display = tr.innerText.toUpperCase().includes(q) ? '' : 'none';
      });
    }
    function showToast(type, msg) {
      const c = document.getElementById('toast-container');
      c.innerHTML = '<div class="toast ' + (type === 'success' ? 'toast-success' : 'toast-error') + '">' + msg + '</div>';
    }
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(mockHtml);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const browser = await launchBrowser();

try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}`);
  assert.equal(await isLoggedInDashboard(page), false);

  await page.setContent(`
    <form onsubmit="event.preventDefault(); window.__submitted = true;">
      <input type="hidden" id="captcha-token" name="captcha_token" value="abc123" />
      <input type="text" name="username" />
      <input type="password" name="password" />
      <input type="text" placeholder="Jawaban" />
      <button type="submit">Masuk ke SIAKAD</button>
    </form>
  `);
  const filled = await fillLoginCredentials(page, '250605110268', 'secret-pin');
  assert.equal(filled, true);
  assert.equal(await page.locator('input[name="username"]').inputValue(), '250605110268');
  assert.equal(await page.locator('input[name="password"]').inputValue(), 'secret-pin');
  const sent = await submitCaptchaAnswer(page, '17');
  assert.equal(sent, true);
  assert.equal(await page.locator('input[placeholder="Jawaban"]').inputValue(), '17');
  assert.equal(await page.evaluate(() => window.__submitted), true);

  await page.setContent(`
    <div style="display:none">Salam, Ahmad Fulan</div>
    <div>KRS &gt; NIM 250605110257</div>
  `);
  const info2 = await scrapeStudentInfo(page);
  assert.equal(info2.nama, 'Ahmad Fulan');
  assert.equal(info2.nim, '250605110257');

  await page.setContent(`
    <div>Salam, HAMIZAN QOWIEM</div>
    <div>KRS &gt; NIM 250605110268</div>
  `);
  const info = await scrapeStudentInfo(page);
  assert.equal(info.nama, 'HAMIZAN QOWIEM');
  assert.equal(info.nim, '250605110268');

  await page.setContent(`
    <table><tbody>
      <tr><td>1</td><td>24060511D13</td><td>NUMERICAL METHODS</td></tr>
    </tbody></table>
    <div class="modal show"><table><tbody><tr><td>1</td><td>24060511D16</td></tr></tbody></table></div>
  `);
  const taken = await getTakenCourseCodes(page);
  assert.equal(taken.has('24060511D13'), true);
  assert.equal(taken.has('24060511D16'), false);

  await page.goto(`http://127.0.0.1:${port}`);
  await ensureKrsSelectionReady(page);

  const resFull = await pickAndAddCourse(page, '24060511D13', 'A', 2000);
  assert.equal(resFull.status, 'full_or_error');

  const resOk = await pickAndAddCourse(page, '24060511D13', 'B', 2000);
  assert.equal(resOk.status, 'success');

  assert.equal(solveCaptchaExpression('3+5-2').answer, 8);
  assert.equal(solveCaptchaExpression('9-4').answer, 5);
  assert.equal(solveCaptchaExpression('3x4').answer, 12);
  assert.equal(solveCaptchaExpression('8/2').answer, 4);
  assert.equal(solveCaptchaExpression('2t1').answer, 3);
  assert.equal(solveCaptchaExpression('abc'), null);

  console.log('ALL TESTS PASSED');
} finally {
  await browser.close();
  server.close();
}
