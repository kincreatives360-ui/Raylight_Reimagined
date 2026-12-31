import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve(process.cwd(), 'src');
const issues = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      walk(fullPath);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      const content = readFileSync(fullPath, 'utf8');
      const rel = path.relative(process.cwd(), fullPath).replaceAll('\\', '/');
      const codeWithoutComments = content
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '');

      if (/<select[\s>]/.test(codeWithoutComments)) {
        issues.push(`${rel}: native <select> element found (use @/components/ui/Select instead)`);
      }
      if (/\/\/\s*@ts-(ignore|nocheck)\b/.test(content)) {
        issues.push(`${rel}: @ts-ignore / @ts-nocheck suppression is disallowed`);
      }
      if (/from\s+['"][^'"]*resources\//.test(content)) {
        issues.push(`${rel}: importing from gitignored resources/ directory is disallowed`);
      }
    }
  }
}

walk(SRC_DIR);

if (issues.length > 0) {
  console.error('Lint check failed:\n' + issues.map((i) => `  - ${i}`).join('\n'));
  process.exit(1);
}

console.log('Lint check passed: 0 native <select>, 0 @ts-ignore/@ts-nocheck, 0 resources/ imports.');
