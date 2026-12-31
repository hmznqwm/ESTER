import readline from 'node:readline';

export const C = {
  red: '\x1b[91m',
  darkRed: '\x1b[31m',
  green: '\x1b[92m',
  yellow: '\x1b[93m',
  white: '\x1b[97m',
  dim: '\x1b[90m',
  reset: '\x1b[0m',
  bold: '\x1b[1m'
};

const LOGO_GRID = [
  '........................',
  '........GGGGGGGG........',
  '......GGGGGGGGGGGG......',
  '....GGGGG..GG..GGGGG....',
  '...GGGG..........GGGG...',
  '...GGG............GGG...',
  '..GGG...GGGGGGGG...GGG..',
  '..GG....GGGGGGGG....GG..',
  '.GGG....GGG.........GGG.',
  '.GG.....GGGGGGG......GG.',
  '.GG.....GGGGGGG......GG.',
  'GGGG....GGG.........GGG.',
  'GGGG....GGG.........GGG.',
  '.GG.....GGGGGGGG.....GG.',
  '.GG.....GGGGGGGG.....GG.',
  '.GGG................GGG.',
  '.RRR............C...GG..',
  '..GGG..........CCC.GGG..',
  '...GGG..........C.GGG...',
  '...GGGG..........GGGG...',
  '....GGGGG..GG..GGGGG....',
  '......GGGGGGGGGGGG......',
  '........GGGGGGGG........',
  '........................'
];

const LOGO_FG = { G: C.green, R: C.green, C: '\x1b[38;2;180;245;200m' };
const LOGO_BG = { G: '\x1b[102m', R: '\x1b[102m', C: '\x1b[48;2;180;245;200m' };
const LOGO_WIDTH = LOGO_GRID[0].length;
const LOGO_LINES = Array.from({ length: LOGO_GRID.length / 2 }, (_, rowIdx) => {
  const top = LOGO_GRID[rowIdx * 2];
  const bot = LOGO_GRID[rowIdx * 2 + 1];
  let out = '';
  for (let x = 0; x < LOGO_WIDTH; x++) {
    const t = top[x];
    const b = bot[x];
    if (t === '.' && b === '.') out += ' ';
    else if (t === b) out += `${LOGO_FG[t]}█${C.reset}`;
    else if (t !== '.' && b === '.') out += `${LOGO_FG[t]}▀${C.reset}`;
    else if (t === '.' && b !== '.') out += `${LOGO_FG[b]}▄${C.reset}`;
    else out += `${LOGO_FG[t]}${LOGO_BG[b]}▀${C.reset}`;
  }
  return out;
});

const BANNER_LINES = [
  '███████╗███████╗████████╗███████╗██████╗ ',
  '██╔════╝██╔════╝╚══██╔══╝██╔════╝██╔══██╗',
  '█████╗  ███████╗   ██║   █████╗  ██████╔╝',
  '██╔══╝  ╚════██║   ██║   ██╔══╝  ██╔══██╗',
  '███████╗███████║   ██║   ███████╗██║  ██║',
  '╚══════╝╚══════╝   ╚═╝   ╚══════╝╚═╝  ╚═╝'
];

function formatWibDate() {
  const now = new Date();
  const text = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).format(now);
  return `${text} WIB`;
}

function boxLine(content, width, visibleLen = content.length) {
  const pad = Math.max(0, width - visibleLen);
  return `${C.green}│${C.reset} ${content}${' '.repeat(pad)} ${C.green}│${C.reset}`;
}

/**
 * Render the green ESTER header banner and live Dashboard box.
 */
export function renderScreen(state) {
  process.stdout.write('\x1b[2J\x1b[3J\x1b[H');
  const width = 82;
  const top = `${C.green}┌${'─'.repeat(width + 2)}┐${C.reset}`;
  const bot = `${C.green}└${'─'.repeat(width + 2)}┘${C.reset}`;

  const bannerOffset = Math.floor((LOGO_LINES.length - BANNER_LINES.length) / 2);
  const gap = '   ';
  const bannerWidth = BANNER_LINES[0].length;
  const contentWidth = LOGO_WIDTH + gap.length + bannerWidth;
  const leftPad = ' '.repeat(Math.max(0, Math.floor((width - contentWidth) / 2)));
  const rightPad = ' '.repeat(Math.max(0, width - contentWidth - leftPad.length));

  console.log(top);
  for (let i = 0; i < LOGO_LINES.length; i++) {
    const bLine = BANNER_LINES[i - bannerOffset];
    const rightPart = bLine ? `${C.bold}${C.green}${bLine}${C.reset}` : ' '.repeat(bannerWidth);
    console.log(`${C.green}│${C.reset} ${leftPad}${LOGO_LINES[i]}${gap}${rightPart}${rightPad} ${C.green}│${C.reset}`);
  }
  console.log(bot);

  const dashTitle = `┌─ ${C.bold}Dashboard${C.reset}${C.green} ${'─'.repeat(width - 10)}┐${C.reset}`;
  console.log(`${C.green}${dashTitle}`);

  const loginLabel = state.loggedIn
    ? `${C.green}[✓] Login Berhasil${C.reset}`
    : `${C.yellow}Belum Login${C.reset}`;
  const loginVisLen = state.loggedIn ? 18 : 11;

  const presetSuffix = state.activePreset ? ` (${state.activePreset})` : '';
  const targetText = `${state.targets.length} matakuliah${presetSuffix}`;
  const settingsText = `${state.delayMs} ms • Timeout ${state.toastTimeoutMs} ms • Retry ${state.retryRounds}x`;
  const rows = [
    ['Tanggal', formatWibDate(), formatWibDate().length],
    ['Status', loginLabel, loginVisLen],
    ['Nama', state.nama || '-', (state.nama || '-').length],
    ['NIM', state.nim || '-', (state.nim || '-').length],
    ['Target', targetText, targetText.length],
    ['Setting', settingsText, settingsText.length]
  ];

  for (const [k, v, vLen] of rows) {
    const keyPart = `${C.dim}${k.padEnd(11)}${C.reset}`;
    const line = `${keyPart} ${v}`;
    console.log(boxLine(line, width, 12 + vLen));
  }
  console.log(bot);

  if (state.targets.length > 0) {
    console.log(`${C.dim}Daftar target:${C.reset}`);
    state.targets.forEach((t, idx) => {
      const kls = Array.isArray(t.kelas) ? t.kelas.join('/') : t.kelas;
      console.log(`  ${C.green}${idx + 1}.${C.reset} ${C.white}${t.kode}${C.reset} ${C.dim}(Kelas ${kls})${C.reset}`);
    });
  }
  console.log('');
}

/**
 * Interactive arrow-key menu selector (Up/Down + Enter, Ctrl+C to exit) without flicker.
 */
export function selectMenu(items, onRender) {
  return new Promise((resolve) => {
    let index = 0;
    const menuLineCount = items.length + 3; // header + items + blank + hint

    const buildMenuLines = () => {
      const lines = [`${C.white}${C.bold}Pilih menu:${C.reset}`];
      items.forEach((item, i) => {
        if (i === index) {
          lines.push(` ${C.green}•${C.reset} ${C.bold}${C.green}${item.label}${C.reset}`);
        } else {
          lines.push(`   ${C.white}${item.label}${C.reset}`);
        }
      });
      lines.push('');
      lines.push(`${C.dim}<Panah atas/bawah • Enter pilih • Ctrl+C batal>${C.reset}`);
      return lines;
    };

    onRender();
    process.stdout.write('\x1b[?25l' + buildMenuLines().join('\n'));

    const redrawMenuOnly = () => {
      const lines = buildMenuLines();
      const moveUp = `\x1b[${menuLineCount - 1}A\r`;
      const body = lines.map((l) => `\x1b[2K${l}`).join('\n');
      process.stdout.write(moveUp + body);
    };

    readline.emitKeypressEvents(process.stdin);
    if (process.stdin.isTTY) process.stdin.setRawMode(true);
    process.stdin.resume();

    const onKeypress = (_str, key) => {
      if (!key) return;
      if (key.ctrl && key.name === 'c') {
        cleanup();
        process.exit(0);
      }
      if (key.name === 'up') {
        index = (index - 1 + items.length) % items.length;
        redrawMenuOnly();
      } else if (key.name === 'down') {
        index = (index + 1) % items.length;
        redrawMenuOnly();
      } else if (key.name === 'return') {
        cleanup();
        process.stdout.write('\n');
        resolve(items[index].value);
      }
    };

    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\x1b[?25h');
    };

    process.stdin.on('keypress', onKeypress);
  });
}

/**
 * Simple line prompt for adding course codes in CLI.
 */
export function askLine(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/**
 * Masked prompt for PIN/password input in CLI.
 */
export function askSecret(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    if (!process.stdin.isTTY) {
      return askLine('').then(resolve);
    }
    let value = '';
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    const onKeypress = (str, key) => {
      if (key && key.ctrl && key.name === 'c') {
        cleanup();
        process.exit(0);
      }
      if (key && key.name === 'return') {
        cleanup();
        process.stdout.write('\n');
        resolve(value.trim());
        return;
      }
      if (key && key.name === 'backspace') {
        if (value.length > 0) {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }
      if (str && !key?.ctrl && !key?.meta) {
        value += str;
        process.stdout.write('*');
      }
    };

    const cleanup = () => {
      process.stdin.removeListener('keypress', onKeypress);
      process.stdin.setRawMode(false);
    };

    process.stdin.on('keypress', onKeypress);
  });
}
