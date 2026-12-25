import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const scriptsDir = path.resolve('scripts');
const testFiles = fs
  .readdirSync(scriptsDir)
  .filter(f => f.startsWith('test_') && f.endsWith('.js'))
  .sort();

console.log(`🧪 Running ${testFiles.length} JavaScript test suites...\n`);

let passed = 0;
const failed = [];

for (const file of testFiles) {
  const fullPath = path.join(scriptsDir, file);
  const res = spawnSync(process.execPath, [fullPath], {
    stdio: 'pipe',
    encoding: 'utf8',
    env: { ...process.env, DB_MODE: 'local' },
  });

  if (res.status === 0) {
    passed += 1;
    console.log(`✅ ${file}`);
  } else {
    failed.push({ file, stderr: res.stderr || res.stdout });
    console.error(`❌ ${file}`);
    if (res.stdout) console.error(res.stdout.trim());
    if (res.stderr) console.error(res.stderr.trim());
  }
}

console.log(`\n📊 Summary: ${passed}/${testFiles.length} test suites passed.`);
if (failed.length > 0) {
  process.exit(1);
}
