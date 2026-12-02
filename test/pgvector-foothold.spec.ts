import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const composePath = join(root, 'docker-compose.yml');
const schemaPath = join(root, 'db/init/001_embeddings.sql');

describe('pgvector foothold', () => {
  it('ships docker-compose.yml with pgvector/pgvector:pg17', () => {
    expect(existsSync(composePath)).toBe(true);
    const compose = readFileSync(composePath, 'utf8');
    expect(compose).toMatch(/image:\s*pgvector\/pgvector:pg17/);
    expect(compose).toMatch(/db\/init/);
  });

  it('ships embeddings schema stub with vector column', () => {
    expect(existsSync(schemaPath)).toBe(true);
    const sql = readFileSync(schemaPath, 'utf8');
    expect(sql).toMatch(/CREATE EXTENSION IF NOT EXISTS vector/i);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS embeddings/i);
    expect(sql).toMatch(/\bcontent\b/i);
    expect(sql).toMatch(/\bmetadata\b/i);
    expect(sql).toMatch(/embedding\s+vector\(768\)/i);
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
  });
});
