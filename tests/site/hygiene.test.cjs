'use strict';

// SECR-06 / T-11-08: secret and client-data files must never cross the
// developer -> git -> deploy boundary. These tests inspect file NAMES only;
// they never open an env file or an export (T-11-10: probes are invented).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const { ROOT, VERCELIGNORE } = require('../_paths.cjs');

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
}

test('SECR-06: no env file or client-data export is tracked by git', () => {
  const files = git(['ls-files', '-z']).split('\0').filter(Boolean);
  assert.ok(files.length > 0, 'git ls-files returned an empty list');

  for (const file of files) {
    const base = file.split('/').pop();
    assert.notEqual(base, '.env', `tracked secret file: ${file}`);
    assert.ok(!base.startsWith('.env.'), `tracked secret file: ${file}`);
    assert.notEqual(base, 'env variables.txt', `tracked secret file: ${file}`);
    assert.ok(!file.startsWith('backups/'), `tracked client data: ${file}`);
    assert.ok(!file.startsWith('Exported JSONs/'), `tracked client data: ${file}`);
  }
});

test('SECR-06: .gitignore is the ignore source for every secret and client-data probe, un-negated', () => {
  const probes = [
    '.env',
    '.env.local',
    '.env.production',
    'env variables.txt',
    'backups/probe.json',
    'Exported JSONs/probe.json'
  ];

  for (const probe of probes) {
    let out;
    try {
      out = git(['check-ignore', '--no-index', '-v', probe]);
    } catch (err) {
      assert.fail(`probe ${probe}: git check-ignore did NOT report the path as ignored (exit ${err.status})`);
    }
    const line = out.split(/\r?\n/).find(Boolean) || '';
    const parts = line.split('\t');
    let source;
    let pattern;
    if (parts.length === 3) {
      // Classic verbose format: <source>\t<pattern>\t<path>
      source = parts[0];
      pattern = parts[1];
    } else {
      assert.equal(parts.length, 2, `probe ${probe}: unexpected check-ignore output: ${JSON.stringify(line)}`);
      // Combined verbose format: <source>:<linenum>:<pattern>\t<path>
      const meta = parts[0];
      const firstColon = meta.indexOf(':');
      assert.ok(firstColon > 0, `probe ${probe}: cannot parse source from ${JSON.stringify(meta)}`);
      source = meta.slice(0, firstColon);
      const afterLine = meta.slice(firstColon + 1);
      const lineColon = afterLine.indexOf(':');
      assert.ok(lineColon > 0, `probe ${probe}: cannot parse pattern from ${JSON.stringify(meta)}`);
      assert.ok(/^\d+$/.test(afterLine.slice(0, lineColon)), `probe ${probe}: expected a line number in ${JSON.stringify(meta)}`);
      pattern = afterLine.slice(lineColon + 1);
    }
    assert.equal(source, '.gitignore', `probe ${probe}: ignore source must be .gitignore, got ${source}`);
    assert.ok(pattern, `probe ${probe}: no matching pattern reported`);
    assert.ok(!pattern.startsWith('!'), `probe ${probe}: matching pattern must not be a negation: ${pattern}`);
  }
});

test('SECR-06: .vercelignore excludes env files and client data with no negations', () => {
  const lines = fs.readFileSync(VERCELIGNORE, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Slash is optional for directory-style entries; the rest match exactly.
  const required = ['.env', '.env.*', 'env variables.txt', 'backups', 'Exported JSONs'];
  for (const entry of required) {
    const present = lines.some((l) => l === entry || l === entry + '/');
    assert.ok(present, `.vercelignore missing required entry: ${entry}`);
  }

  for (const line of lines) {
    assert.ok(!line.startsWith('!'), `.vercelignore must not contain a negation: ${line}`);
  }
});