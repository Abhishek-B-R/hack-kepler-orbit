/**
 * House style check: no em dash or en dash characters in any tracked text file.
 * Run with: node scripts/check-text.ts
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BANNED = /[\u2013\u2014]/u;
const BINARY = /\.(png|jpg|jpeg|gif|webp|ico|woff2?)$/iu;

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n')
  .filter((file) => file !== '' && !BINARY.test(file) && file !== 'package-lock.json');

const problems: string[] = [];
for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue; // listed but deleted in the working tree
  }
  text.split('\n').forEach((line, index) => {
    if (BANNED.test(line)) problems.push(`${file}:${index + 1}: ${line.trim().slice(0, 100)}`);
  });
}

if (problems.length > 0) {
  console.error(`Found em or en dashes:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`Checked ${files.length} files: no em or en dashes.`);
