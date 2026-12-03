import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const findings = [];
const excluded = new Set(['.git', '.openai', '.connect-ai-dev', 'node_modules', 'release']);
const rules = [
  ['personal-path', /[A-Z]:[/\\]+Users[/\\]+(?!Public\b|Default\b)[^/\\\s'";]+/i],
  ['personal-email', /\b[A-Z0-9._%+-]+@(?!example\.(?:com|org|net)\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/i],
  ['fixed-conversation-id', /["'](?:threadId|conversationId|cascadeId)["']\s*:\s*["'][a-f0-9-]{32,36}["']/i],
  ['possible-secret', /\b(?:sk-[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{24,}|AIza[A-Za-z0-9_-]{30,})\b|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excluded.has(entry.name) || ['PUBLICATION-CHECK.json', 'audit-public.mjs'].includes(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!/\.(?:mjs|cjs|js|json|html|py|md|txt|yml|yaml|toml)$/.test(entry.name)) continue;
    const source = fs.readFileSync(file, 'utf8');
    for (const [type, pattern] of rules) {
      if (pattern.test(source)) findings.push({ file: path.relative(root, file).replaceAll('\\', '/'), type });
    }
  }
}
walk(root);
const runtimeDataIncluded = fs.existsSync(path.join(root, '.openai'));
const result = {
  publicReady: findings.length === 0 && !runtimeDataIncluded,
  scope: 'Pattern scan only; does not guarantee absence of secrets.',
  runtimeDataIncluded,
  findings,
  remaining: findings.length || runtimeDataIncluded ? ['Resolve findings and exclude private runtime data before publication.'] : [],
};
fs.writeFileSync(path.join(root, 'PUBLICATION-CHECK.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ publicReady: result.publicReady, findings: findings.length, possibleSecrets: findings.filter(x => x.type === 'possible-secret').length }));
process.exitCode = result.publicReady ? 0 : 2;
