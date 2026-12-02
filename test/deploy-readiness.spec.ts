import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const dockerfilePath = join(root, 'Dockerfile');
const composePath = join(root, 'docker-compose.yml');
const dockerignorePath = join(root, '.dockerignore');

describe('deploy readiness', () => {
  it('ships a multi-stage Dockerfile that runs dist/main.js on port 3000', () => {
    expect(existsSync(dockerfilePath)).toBe(true);
    const dockerfile = readFileSync(dockerfilePath, 'utf8');
    expect(dockerfile).toMatch(/FROM\s+node:/i);
    expect(dockerfile).toMatch(/npm run build/i);
    expect(dockerfile).toMatch(/dist\/main\.js/);
    expect(dockerfile).toMatch(/EXPOSE\s+3000/);
    expect(dockerfile).toMatch(/HEALTHCHECK/i);
    expect(dockerfile).toMatch(/\/health/);
  });

  it('ships .dockerignore excluding node_modules and local artifacts', () => {
    expect(existsSync(dockerignorePath)).toBe(true);
    const ignore = readFileSync(dockerignorePath, 'utf8');
    expect(ignore).toMatch(/node_modules/);
    expect(ignore).toMatch(/\.git/);
  });

  it('extends docker-compose with app service healthcheck on /health and pgvector postgres', () => {
    expect(existsSync(composePath)).toBe(true);
    const compose = readFileSync(composePath, 'utf8');
    expect(compose).toMatch(/pgvector\/pgvector:pg17/);
    expect(compose).toMatch(/^\s+app:/m);
    expect(compose).toMatch(/build:\s*\./);
    expect(compose).toMatch(/\/health/);
    expect(compose).toMatch(/depends_on/);
    expect(compose).toMatch(/postgres/);
    expect(compose).toMatch(/DATABASE_URL/);
  });

  it('validates docker compose config when docker is available', () => {
    let dockerOk = false;
    try {
      execFileSync('docker', ['compose', 'version'], {
        cwd: root,
        stdio: 'ignore',
      });
      dockerOk = true;
    } catch {
      // Skip compose validation when Docker CLI is unavailable in CI/sandbox.
    }

    if (!dockerOk) {
      expect(existsSync(composePath)).toBe(true);
      return;
    }

    const output = execFileSync('docker', ['compose', 'config'], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(output).toMatch(/pgvector\/pgvector:pg17/);
    expect(output).toMatch(/slippery_sweden/);
    expect(output).toMatch(/\/health/);
  });
});