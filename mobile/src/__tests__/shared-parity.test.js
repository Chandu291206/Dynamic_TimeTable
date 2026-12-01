/**
 * The framework-free modules copied from the web must stay byte-identical (minus the header line).
 * If this fails, re-copy from frontend/ (see each file's first line).
 */
const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '../../..');
const pairs = [
  ['frontend/src/utils/time.js', 'mobile/src/shared/time.js'],
  ['frontend/src/utils/roomUtils.js', 'mobile/src/shared/roomUtils.js'],
  ['frontend/src/utils/excelTimetableConverter.js', 'mobile/src/shared/excelTimetableConverter.js'],
  ['frontend/src/api/admin.js', 'mobile/src/api/admin.js'],
  ['frontend/src/api/cr.js', 'mobile/src/api/cr.js'],
  ['frontend/src/api/faculty.js', 'mobile/src/api/faculty.js'],
  ['frontend/src/api/public.js', 'mobile/src/api/public.js'],
];

describe('shared modules match the web app', () => {
  const webPresent = fs.existsSync(path.join(repo, 'frontend/src'));
  it.each(pairs)('%s == %s', (web, mobile) => {
    if (!webPresent) return;
    const webSrc = fs.readFileSync(path.join(repo, web), 'utf8');
    const mobileSrc = fs.readFileSync(path.join(repo, mobile), 'utf8').split('\n').slice(1).join('\n');
    expect(mobileSrc).toBe(webSrc);
  });
});
