#!/usr/bin/env bash
# Cursor stop hook: if undeclared imports remain, follow up so the agent fixes manifests.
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

status = data.get("status") or "completed"
loop_count = int(data.get("loop_count") or 0)

# Only nag on successful completion; don't fight aborts/errors.
if status != "completed":
    print("{}")
    sys.exit(0)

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

# Prefer git top-level when available
try:
    top = subprocess.check_output(
        ["git", "-C", root, "rev-parse", "--show-toplevel"],
        text=True,
        stderr=subprocess.DEVNULL,
    ).strip()
    if top:
        root = top
except Exception:
    pass

manifests = (
    "package.json",
    "Cargo.toml",
    "pyproject.toml",
    "requirements.txt",
)
if not any(os.path.isfile(os.path.join(root, m)) for m in manifests):
    print("{}")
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
    print("{}")
    sys.exit(0)

proc = subprocess.run(
    ["node", checker_path, "--root", root],
    capture_output=True,
    text=True,
)
if proc.returncode == 0:
    print("{}")
    sys.exit(0)

if loop_count >= 2:
    # Avoid infinite loops; surface once more as empty follow-up after limit.
    print("{}")
    sys.exit(0)

out = ((proc.stdout or "") + (proc.stderr or "")).strip()[:3500]
msg = (
    "STOP: undeclared third-party imports were detected. "
    "Do not claim work is complete. Follow the declare-dependencies skill: "
    "add each package to the manifest, install, run the check script until exit 0, "
    "then continue.\n\n"
    f"{out}"
)
print(json.dumps({"followup_message": msg}))
PY
