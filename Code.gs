const SHEET_NAME = 'Dune Fennec Waitlist';
const SHEET_ID_PROPERTY = 'WAITLIST_SPREADSHEET_ID';
const STEPS = ['follow', 'boost', 'reply', 'post', 'wallet'];
const FIELDS = ['sessionKey', 'step', 'username', 'replyUrl', 'replyKey', 'postUrl', 'postKey', 'wallet', 'walletKey', 'submittedAt'];
const HEADERS = ['Session key', 'Step', 'X username', 'Reply URL', 'Reply key', 'Post URL', 'Post key', 'Wallet address', 'Wallet key', 'Submitted at (UTC)'];

function doGet() {
  const page = HtmlService.createTemplateFromFile('Index');
  page.appUrl = ScriptApp.getService().getUrl();
  return page.evaluate()
    .setTitle('Dune Fennec — Waitlist')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

function readWaitlist(token) {
  const key = sessionKey_(token);
  if (!key) return result_(null);
  const sheet = waitlistSheet_(false);
  return result_(readEntry_(sheet, key));
}

function updateWaitlist(token, input) {
  const key = sessionKey_(token);
  if (!key) return result_(null, 'Open the waitlist again to start a session.');
  const action = input && input.action;
  const step = STEPS.indexOf(action);
  if (action !== 'username' && step === -1) return result_(null, 'Choose a waitlist quest.');
  const username = action === 'username' ? normalizeUsername_(input.username) : '';

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'The waitlist is busy. Please try again.' };
  try {
    const sheet = waitlistSheet_(Boolean(username));
    const entry = readEntry_(sheet, key);
    const current = entry || { sessionKey: key, step: 0 };
    if (action === 'username') {
      if (!username) return result_(entry, 'Enter your own X username using up to 15 letters, numbers or underscores.');
      if (current.step >= 3 && current.username !== username) {
        return result_(entry, 'Your username is locked to the comment you submitted.');
      }
      current.username = username;
    } else {
      if (!entry || step > current.step) return result_(entry, 'Complete the previous quest first.');
      if (step < current.step) return result_(entry);
      const error = applyQuest_(sheet, current, action, input);
      if (error) return result_(entry, error);
      current.step++;
    }
    const row = current.row || sheet.getLastRow() + 1;
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100);
    sheet.getRange(row, 1, 1, FIELDS.length).setValues([FIELDS.map(field => current[field] ?? '')]);
    SpreadsheetApp.flush();
    return result_(current);
  } finally {
    lock.releaseLock();
  }
}

function applyQuest_(sheet, entry, action, input) {
  if (action === 'reply' || action === 'post') {
    const proof = parseStatus_(input.url);
    if (!proof) return 'Paste the full status link from your own X account.';
    if (proof.username !== entry.username) return 'Use a link from @' + entry.username + '.';
    if (action === 'post' && proof.key === entry.replyKey) return 'Paste the link to your separate X post.';
    if (findRow_(sheet, action + 'Key', proof.key)) return 'This X link has already been submitted.';
    entry[action + 'Url'] = proof.url;
    entry[action + 'Key'] = proof.key;
  }
  if (action === 'wallet') {
    const wallet = parseWallet_(input.address);
    if (!wallet) return 'Enter a valid Ethereum-compatible or Solana public address.';
    if (findRow_(sheet, 'walletKey', wallet.key)) return 'This wallet already has a waitlist entry.';
    entry.wallet = wallet.address;
    entry.walletKey = wallet.key;
    entry.submittedAt = new Date().toISOString();
  }
  return null;
}

function waitlistSheet_(initialize) {
  const id = PropertiesService.getScriptProperties().getProperty(SHEET_ID_PROPERTY);
  if (!id) throw new Error('Set WAITLIST_SPREADSHEET_ID in the Apps Script project settings.');
  const book = SpreadsheetApp.openById(id.trim());
  const sheet = book.getSheetByName(SHEET_NAME) || (initialize ? book.insertSheet(SHEET_NAME) : null);
  if (!sheet) return null;
  const header = sheet.getRange(1, 1, 1, HEADERS.length);
  if (!sheet.getLastRow()) {
    if (!initialize) return null;
    header.setValues([HEADERS]);
    sheet.getRange('C:J').setNumberFormat('@');
    sheet.setFrozenRows(1);
  } else if (header.getValues()[0].some((name, index) => name !== HEADERS[index])) {
    throw new Error('The Dune Fennec Waitlist tab has a different header. Use the documented header or rename that tab.');
  }
  return sheet;
}

function findRow_(sheet, field, value) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const cell = sheet.getRange(2, FIELDS.indexOf(field) + 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(value).matchEntireCell(true).matchCase(true).findNext();
  return cell ? cell.getRow() : 0;
}

function readEntry_(sheet, key) {
  const row = findRow_(sheet, 'sessionKey', key);
  if (!row) return null;
  const values = sheet.getRange(row, 1, 1, FIELDS.length).getValues()[0];
  const entry = { row };
  FIELDS.forEach((field, index) => { entry[field] = values[index]; });
  return entry;
}

function result_(entry, error) {
  const state = { step: entry?.step ?? 0, username: entry?.username || null, wallet: entry?.wallet || null };
  return error ? { ok: false, error, state } : { ok: true, state };
}

function sessionKey_(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8);
  return 's:' + Utilities.base64EncodeWebSafe(digest);
}

function normalizeUsername_(value) {
  const username = typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
  return /^[a-z0-9_]{1,15}$/.test(username) && username !== 'dunefennecc' ? username : '';
}

function parseStatus_(value) {
  if (typeof value !== 'string' || value.length > 400) return null;
  const match = value.trim().match(/^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\/([a-z0-9_]{1,15})\/status\/([1-9]\d{0,24})\/?(?:[?#][^\s]*)?$/i);
  if (!match || !normalizeUsername_(match[1])) return null;
  return { username: match[1].toLowerCase(), key: 'x:' + match[2], url: 'https://x.com/' + match[1] + '/status/' + match[2] };
}

function parseWallet_(value) {
  if (typeof value !== 'string' || value.length > 80) return null;
  const address = value.trim();
  if (/^0x[0-9a-f]{40}$/i.test(address) && !/^0x0{40}$/i.test(address)) {
    return { address, key: 'w:' + address.toLowerCase() };
  }
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return null;
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const bytes = [];
  for (const character of address) {
    let carry = alphabet.indexOf(character);
    for (let index = 0; index < bytes.length; index++) {
      carry += bytes[index] * 58;
      bytes[index] = carry & 255;
      carry >>= 8;
    }
    while (carry) {
      bytes.push(carry & 255);
      carry >>= 8;
    }
  }
  const leadingZeroes = address.match(/^1*/)[0].length;
  return bytes.length && bytes.length + leadingZeroes === 32 ? { address, key: 'w:' + address } : null;
}
