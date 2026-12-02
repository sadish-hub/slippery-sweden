#!/usr/bin/env bash
# Cursor beforeShellExecution hook: block `git commit` when imports are undeclared.
# Reads JSON on stdin; prints JSON permission decision on stdout.
set -euo pipefail

input="$(cat || true)"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

root="${CURSOR_PROJECT_DIR:-${CURSOR_WORKSPACE_ROOT:-$PWD}}"
checker="${script_dir}/check-declared-deps.mjs"

python3 - "$input" "$script_dir" "$root" "$checker" <<'PY'
import json, os, subprocess, sys

raw, script_dir, root, checker = sys.argv[1:5]
try:
    data = json.loads(raw) if raw else {}
except json.JSONDecodeError:
    data = {}

for key in ("cwd", "working_directory"):
    val = data.get(key)
    if isinstance(val, str) and val.strip():
        root = val
        break
for key in ("workspace_roots", "workspaceRoots"):
    val = data.get(key)
    if isinstance(val, list) and val and isinstance(val[0], str):
        root = val[0]
        break

cmd = data.get("command") or data.get("cmd") or ""
import re
if not re.search(r"(^|[\s;&|])git\s+commit(\s|$)", cmd):
    print(json.dumps({"permission": "allow"}))
    sys.exit(0)

candidates = [
    checker,
    "/cursor/stores/user/skills/declare-dependencies/scripts/check-declared-deps.mjs",
    os.path.expanduser("~/.cursor/skills/declare-dependencies/scripts/check-declared-deps.mjs"),
    os.path.expanduser("~/.cursor/hooks/check-declared-deps.mjs"),
    os.path.join(script_dir, "check-declared-deps.mjs"),
]
checker_path = next((c for c in candidates if c and os.path.isfile(c)), None)
if not checker_path:
    print(json.dumps({
        "permission": "ask",
        "user_message": "declare-dependencies checker missing; cannot verify manifests before commit.",
    }))
    sys.exit(0)

manifests = (
    "package.json",
    "Cargo.toml",
    "pyproject.toml",
    "requirements.txt",
)
if not any(os.path.isfile(os.path.join(root, m)) for m in manifests):
    print(json.dumps({"permission": "allow"}))
    sys.exit(0)

proc = subprocess.run(
    ["node", checker_path, "--root", root],
    capture_output=True,
    text=True,
)
out = (proc.stdout or "") + (proc.stderr or "")
if proc.returncode == 0:
    print(json.dumps({"permission": "allow"}))
    sys.exit(0)

print(json.dumps({
    "permission": "deny",
    "user_message": (
        "Blocked git commit: undeclared third-party imports. "
        "Add them to package.json / requirements / Cargo.toml, install, re-run the check, then commit.\n\n"
        + out[:4000]
    ),
}))
PY
