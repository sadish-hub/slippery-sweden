# Agent notes — slippery-sweden

## Dependencies (required)

Follow the personal skill **declare-dependencies** (Sadish user store):

- Skill: `/cursor/stores/user/skills/declare-dependencies/SKILL.md`
- Install / hooks: `/cursor/stores/user/skills/declare-dependencies/INSTALL.md`

**Rule:** every third-party `import` must be listed in `package.json` in the same change. Tests that pass via mocks are not enough. Do not claim dependencies were added unless the manifest diff shows them.

**Verify before commit or “done”:**

```bash
node .cursor/hooks/check-declared-deps.mjs --root .
# or
node /cursor/stores/user/skills/declare-dependencies/scripts/check-declared-deps.mjs --root .
```

This repo also enables Cursor project hooks (`.cursor/hooks.json`) that block `git commit` and nudge on agent `stop` when undeclared imports remain.
