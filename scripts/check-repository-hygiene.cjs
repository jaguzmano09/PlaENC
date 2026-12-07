// Check the Git index, not ignored local files. Never print file contents.
const { execFileSync } = require('node:child_process');

const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0').filter(Boolean);
const forbidden = [
  /(^|\/)\.env(?:\.|$)/i,
  /^(?:node_modules|\.next|out|coverage|\.vercel|playwright-report|test-results)\//,
  /^supabase\/(?:\.temp|\.branches)\//,
  /\.(?:pem|key|pfx|p12|har|dump|tsbuildinfo)$/i,
  /(^|\/)(?:storageState|storage-state|auth-state)\.json$/i,
];
const violations = paths.filter(path => forbidden.some(rule => rule.test(path)));
if (violations.length) {
  console.error('Remove these local or sensitive artifacts from the Git index:');
  for (const path of violations) console.error(`- ${path}`);
  process.exitCode = 1;
} else {
  console.log('Repository path hygiene passed. This is not a content or history secret scan.');
}
