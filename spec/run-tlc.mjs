/**
 * Runs the TLA+ model checker (TLC) over the specifications in this folder.
 *
 *   node spec/run-tlc.mjs
 *
 * The checker jar is downloaded on first use into spec/.tools (gitignored).
 * Requires Java 11 or newer on PATH.
 *
 * Runs:
 *   1. PublishGate.cfg              -> must find no error
 *   2. BackupRetention.cfg          -> must find no error
 *   3. PublishGateCounterexample.cfg -> must VIOLATE NoPrivateInManifest
 *
 * The third run is the point of the exercise: it proves the checker can find
 * the exact defect the gate prevents. A formal model that cannot fail proves
 * nothing.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jarPath = path.join(here, '.tools', 'tla2tools.jar');
const jarUrl =
  'https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar';

async function ensureJar() {
  if (fs.existsSync(jarPath) && fs.statSync(jarPath).size > 1_000_000) return;
  fs.mkdirSync(path.dirname(jarPath), { recursive: true });
  process.stdout.write(`Downloading TLC to ${path.relative(process.cwd(), jarPath)} ...\n`);
  const res = await fetch(jarUrl, { redirect: 'follow' });
  if (!res.ok) throw new Error(`TLC download failed: ${res.status} ${res.statusText}`);
  fs.writeFileSync(jarPath, Buffer.from(await res.arrayBuffer()));
}

function tlc(config, module) {
  const args = ['-cp', jarPath, 'tlc2.TLC', '-config', config, module];
  const result = execFileSync('java', args, {
    cwd: here,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return result;
}

function main() {
  const checks = [
    { config: 'PublishGate.cfg', module: 'PublishGate.tla', expectViolation: false },
    { config: 'BackupRetention.cfg', module: 'BackupRetention.tla', expectViolation: false },
    {
      config: 'PublishGateCounterexample.cfg',
      module: 'PublishGate.tla',
      expectViolation: true,
      invariant: 'NoPrivateInManifest',
    },
  ];

  const summary = [];

  for (const check of checks) {
    let output = '';
    let failed = false;
    try {
      output = tlc(check.config, check.module);
    } catch (err) {
      failed = true;
      output = `${err.stdout ?? ''}\n${err.stderr ?? ''}`;
    }

    const violated = /is violated/.test(output);
    const clean = !failed && !violated;

    if (check.expectViolation) {
      if (!violated) {
        console.error(output);
        throw new Error(
          `${check.config}: expected TLC to violate ${check.invariant} but it did not.`
        );
      }
    } else if (!clean) {
      console.error(output);
      throw new Error(`${check.config}: TLC reported an error.`);
    }

    const states = /([0-9]+) states generated/.exec(output)?.[1] ?? '?';
    summary.push({
      config: check.config,
      result: check.expectViolation ? 'violation found (expected)' : 'no error',
      states,
    });
  }

  console.log('\nFormal analysis summary');
  for (const row of summary) {
    console.log(`  ${row.config.padEnd(32)} ${row.result.padEnd(26)} states=${row.states}`);
  }
}

await ensureJar();
main();
