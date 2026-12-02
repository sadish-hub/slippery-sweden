import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');

function readJson(rel: string): Record<string, unknown> {
  return JSON.parse(readFileSync(resolve(ROOT, rel), 'utf8')) as Record<
    string,
    unknown
  >;
}

describe('CI eval gate (org-ready verify)', () => {
  it('defines npm run verify:ci chaining test, evals, declare-deps, and build', () => {
    const pkg = readJson('package.json');
    const scripts = pkg.scripts as Record<string, string>;
    expect(scripts['verify:ci']).toBeDefined();
    const cmd = scripts['verify:ci'];
    expect(cmd).toMatch(/npm test|vitest/);
    expect(cmd).toMatch(/evals/);
    expect(cmd).toMatch(/evals:threshold-gate/);
    expect(cmd).toMatch(/check-declared-deps/);
    expect(cmd).toMatch(/build/);
  });

  it('ships a GitHub Actions workflow that runs verify:ci on push and pull_request', () => {
    const workflow = readFileSync(
      resolve(ROOT, '.github/workflows/ci.yml'),
      'utf8',
    );
    expect(workflow).toMatch(/verify:ci/);
    expect(workflow).toMatch(/pull_request/);
    expect(workflow).toMatch(/push/);
    expect(workflow).toMatch(/GOOGLE_API_KEY/);
    expect(workflow).toMatch(/NODE_ENV:\s*test/);
  });
});