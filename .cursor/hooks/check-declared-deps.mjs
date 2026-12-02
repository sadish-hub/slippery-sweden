#!/usr/bin/env node
/**
 * check-declared-deps.mjs
 *
 * Compare third-party imports/requires against declared manifests.
 * Supports Node (package.json), Python (requirements*.txt / pyproject.toml),
 * and Rust (Cargo.toml) when those manifests exist.
 *
 * Exit 0 = OK, Exit 1 = missing declarations, Exit 2 = usage/IO error.
 *
 * Usage:
 *   node check-declared-deps.mjs [--root DIR] [--json] [--strict-dev]
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const NODE_BUILTINS = new Set([
  'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console',
  'constants', 'crypto', 'dgram', 'diagnostics_channel', 'dns', 'domain',
  'events', 'fs', 'http', 'http2', 'https', 'inspector', 'module', 'net',
  'os', 'path', 'perf_hooks', 'process', 'punycode', 'querystring', 'readline',
  'repl', 'stream', 'string_decoder', 'sys', 'timers', 'tls', 'trace_events',
  'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib',
]);

const SKIP_DIR_NAMES = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.turbo',
  '.venv', 'venv', '__pycache__', 'target', '.cursor', '.tox', 'vendor',
]);

const CODE_EXTS = new Set([
  '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts',
  '.py', '.pyi', '.rs',
]);

function parseArgs(argv) {
  const out = { root: process.cwd(), json: false, strictDev: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--root') out.root = path.resolve(argv[++i] ?? '');
    else if (a === '--json') out.json = true;
    else if (a === '--strict-dev') out.strictDev = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else {
      console.error(`Unknown arg: ${a}`);
      out.help = true;
    }
  }
  return out;
}

function walkFiles(dir, files = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.') && ent.name !== '.env.example') {
      if (ent.isDirectory() && !SKIP_DIR_NAMES.has(ent.name)) {
        // skip hidden dirs except we already filter via SKIP
      }
      if (ent.isDirectory()) continue;
    }
    if (SKIP_DIR_NAMES.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, files);
    else if (CODE_EXTS.has(path.extname(ent.name))) files.push(full);
  }
  return files;
}

function packageNameFromSpecifier(spec) {
  if (!spec || spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('#')) {
    return null;
  }
  if (spec.startsWith('node:')) return null;
  if (spec.startsWith('npm:') || spec.startsWith('jsr:')) {
    spec = spec.slice(4);
  }
  const cleaned = spec.split('?')[0].split('#')[0];
  if (cleaned.startsWith('@')) {
    const parts = cleaned.split('/');
    if (parts.length < 2) return null;
    return `${parts[0]}/${parts[1]}`;
  }
  const base = cleaned.split('/')[0];
  if (!base || NODE_BUILTINS.has(base)) return null;
  return base;
}

function extractJsImports(source) {
  const specs = new Set();
  const patterns = [
    /\bfrom\s+['"]([^'"]+)['"]/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bexport\s+\*\s+from\s+['"]([^'"]+)['"]/g,
  ];
  for (const re of patterns) {
    for (const m of source.matchAll(re)) specs.add(m[1]);
  }
  return specs;
}

function extractPyImports(source) {
  const specs = new Set();
  for (const m of source.matchAll(/^\s*(?:from|import)\s+([A-Za-z_][\w]*)/gm)) {
    specs.add(m[1]);
  }
  return specs;
}

function extractRsExternCrates(source) {
  const specs = new Set();
  for (const m of source.matchAll(/\bextern\s+crate\s+([A-Za-z_][\w]*)/g)) {
    specs.add(m[1]);
  }
  for (const m of source.matchAll(/\buse\s+([A-Za-z_][\w]*)::/g)) {
    specs.add(m[1]);
  }
  return specs;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function declaredNodePackages(pkg) {
  const declared = new Set();
  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    const block = pkg[field] || {};
    for (const name of Object.keys(block)) declared.add(name);
  }
  return declared;
}

function runtimeNodePackages(pkg) {
  const runtime = new Set();
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    const block = pkg[field] || {};
    for (const name of Object.keys(block)) runtime.add(name);
  }
  return runtime;
}

function parseRequirementsTxt(text) {
  const names = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('-')) continue;
    const name = line.split(/[<=>!~\[]/)[0].trim();
    if (name) names.add(name.toLowerCase());
  }
  return names;
}

function parsePyprojectDeps(text) {
  const names = new Set();
  // naive: capture quoted package names in dependency arrays / poetry / pep621
  for (const m of text.matchAll(/["']([A-Za-z0-9_.-]+)(?:\[.*?\])?["']\s*(?:,|<|>|=|~|!|$)/g)) {
    const n = m[1];
    if (!['dependencies', 'dev-dependencies', 'optional-dependencies', 'python'].includes(n)) {
      // filter common TOML keys that look like names when quoted poorly — keep broad
    }
  }
  // Better: lines under [project] dependencies = [ "foo>=1", ... ]
  const depBlocks = [
    ...text.matchAll(/dependencies\s*=\s*\[([\s\S]*?)\]/gi),
  ];
  for (const block of depBlocks) {
    for (const m of block[1].matchAll(/["']([A-Za-z0-9_.-]+)/g)) {
      names.add(m[1].toLowerCase());
    }
  }
  return names;
}

function parseCargoDeps(text) {
  const names = new Set();
  let inDeps = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^\[/.test(line)) {
      inDeps = /^\[(dependencies|dev-dependencies|build-dependencies)(\..*)?\]$/.test(line)
        || /^\[.*\.dependencies\]$/.test(line);
      continue;
    }
    if (!inDeps || !line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Za-z0-9_-]+)\s*=/);
    if (m) names.add(m[1].replace(/-/g, '_'));
  }
  // also keep hyphen form
  const hyphen = new Set(names);
  for (const n of names) hyphen.add(n.replace(/_/g, '-'));
  return hyphen;
}

function isTestPath(filePath) {
  const p = filePath.replace(/\\/g, '/');
  return (
    /(^|\/)(test|tests|__tests__|spec|specs)(\/|$)/.test(p) ||
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(p)
  );
}

function pyStdlibHint(name) {
  // tiny allowlist of common stdlib modules so we don't false-positive hard
  const std = new Set([
    'abc', 'asyncio', 'collections', 'contextlib', 'copy', 'csv', 'dataclasses',
    'datetime', 'enum', 'functools', 'hashlib', 'http', 'importlib', 'io', 'json',
    'logging', 'math', 'os', 'pathlib', 're', 'shutil', 'subprocess', 'sys',
    'tempfile', 'threading', 'time', 'typing', 'unittest', 'urllib', 'uuid',
    'warnings', 'weakref', 'xml', 'zipfile',
  ]);
  return std.has(name);
}

function rsStdHint(name) {
  return new Set([
    'std', 'core', 'alloc', 'proc_macro', 'test', 'crate', 'self', 'super',
  ]).has(name);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.root) {
    console.log(`Usage: node check-declared-deps.mjs [--root DIR] [--json] [--strict-dev]

Checks that third-party imports are declared in package.json / Python manifests / Cargo.toml.
Exit 0 if clean, 1 if undeclared imports found.`);
    process.exit(args.help ? 0 : 2);
  }

  const root = args.root;
  const files = walkFiles(root);
  const missing = [];
  const findings = [];

  const pkgPath = path.join(root, 'package.json');
  const hasNode = fs.existsSync(pkgPath);
  let declaredNode = new Set();
  let runtimeNode = new Set();
  if (hasNode) {
    const pkg = readJson(pkgPath);
    declaredNode = declaredNodePackages(pkg);
    runtimeNode = runtimeNodePackages(pkg);
  }

  let declaredPy = new Set();
  const hasPy =
    fs.existsSync(path.join(root, 'pyproject.toml')) ||
    fs.existsSync(path.join(root, 'requirements.txt')) ||
    fs.existsSync(path.join(root, 'requirements-dev.txt'));
  if (hasPy) {
    for (const name of ['requirements.txt', 'requirements-dev.txt', 'requirements-test.txt']) {
      const p = path.join(root, name);
      if (fs.existsSync(p)) {
        for (const n of parseRequirementsTxt(fs.readFileSync(p, 'utf8'))) declaredPy.add(n);
      }
    }
    const pyproject = path.join(root, 'pyproject.toml');
    if (fs.existsSync(pyproject)) {
      for (const n of parsePyprojectDeps(fs.readFileSync(pyproject, 'utf8'))) declaredPy.add(n);
    }
  }

  let declaredRs = new Set();
  const cargoPath = path.join(root, 'Cargo.toml');
  const hasRs = fs.existsSync(cargoPath);
  if (hasRs) {
    declaredRs = parseCargoDeps(fs.readFileSync(cargoPath, 'utf8'));
  }

  if (!hasNode && !hasPy && !hasRs) {
    console.error(`No package.json, Python dependency manifest, or Cargo.toml under ${root}`);
    process.exit(2);
  }

  for (const file of files) {
    const ext = path.extname(file);
    const rel = path.relative(root, file);
    let source;
    try {
      source = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }

    if (hasNode && ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts'].includes(ext)) {
      for (const spec of extractJsImports(source)) {
        const name = packageNameFromSpecifier(spec);
        if (!name) continue;
        const inDecl = declaredNode.has(name);
        if (!inDecl) {
          const item = {
            ecosystem: 'node',
            package: name,
            specifier: spec,
            file: rel,
            reason: 'not in package.json dependencies/devDependencies/optional/peer',
          };
          findings.push(item);
          missing.push(item);
          continue;
        }
        if (args.strictDev && !isTestPath(file) && !runtimeNode.has(name) && declaredNode.has(name)) {
          // only flag if ONLY in devDependencies
          const onlyDev = !runtimeNode.has(name);
          if (onlyDev) {
            const item = {
              ecosystem: 'node',
              package: name,
              specifier: spec,
              file: rel,
              reason: 'imported from non-test code but only listed in devDependencies (--strict-dev)',
            };
            findings.push(item);
            missing.push(item);
          }
        }
      }
    }

    if (hasPy && (ext === '.py' || ext === '.pyi')) {
      for (const name of extractPyImports(source)) {
        if (pyStdlibHint(name)) continue;
        // local modules: if a matching .py exists under root, skip
        const localHit =
          fs.existsSync(path.join(root, `${name}.py`)) ||
          fs.existsSync(path.join(root, name, '__init__.py'));
        if (localHit) continue;
        if (!declaredPy.has(name.toLowerCase()) && !declaredPy.has(name)) {
          const item = {
            ecosystem: 'python',
            package: name,
            specifier: name,
            file: rel,
            reason: 'not found in requirements*.txt / pyproject.toml dependency lists',
          };
          findings.push(item);
          missing.push(item);
        }
      }
    }

    if (hasRs && ext === '.rs') {
      for (const name of extractRsExternCrates(source)) {
        if (rsStdHint(name)) continue;
        if (!declaredRs.has(name) && !declaredRs.has(name.replace(/_/g, '-'))) {
          const item = {
            ecosystem: 'rust',
            package: name,
            specifier: name,
            file: rel,
            reason: 'not found in Cargo.toml [dependencies]',
          };
          findings.push(item);
          missing.push(item);
        }
      }
    }
  }

  // de-dupe by ecosystem+package+file+reason
  const seen = new Set();
  const unique = [];
  for (const f of missing) {
    const key = `${f.ecosystem}|${f.package}|${f.file}|${f.reason}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(f);
  }

  if (args.json) {
    console.log(JSON.stringify({ ok: unique.length === 0, missing: unique, root }, null, 2));
  } else if (unique.length === 0) {
    console.log(`OK: all scanned third-party imports are declared under ${root}`);
  } else {
    console.error(`MISSING DECLARATIONS (${unique.length}) under ${root}:`);
    for (const f of unique) {
      console.error(`  - [${f.ecosystem}] ${f.package}  ← ${f.file}  (${f.specifier})`);
      console.error(`      ${f.reason}`);
    }
    console.error('\nFix: add each package to the manifest, install, then re-run this check.');
    console.error('Do not claim deps were added until package.json/requirements/Cargo.toml lists them.');
  }

  process.exit(unique.length === 0 ? 0 : 1);
}

main();
