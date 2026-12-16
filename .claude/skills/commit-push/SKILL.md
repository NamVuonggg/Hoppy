---
name: commit-push
description: Check, commit and push all of Hoppy's pending work to origin/main in one go — secrets / build-leftover scan of what is staged, build (vue-tsc + vite, side panel and area picker), Node tests, browser tests when a Chromium is set up, one descriptive commit, push. Use when the user types /commit-push or asks to commit and push ("commit và push", "đẩy code lên").
---

# /commit-push — check, commit, push

The user invoking this skill **is** the request to commit and push: don't ask for permission again. Stop and ask only
when a check below fails or something looks like a secret. Report in Vietnamese at the end. Code, comments, docs and the
commit message stay in English.

Work from the repo root (`/Users/namvuong/Desktop/Projects/Hoppy`). Everything pending is included — the user's, other
agents' and yours — unless the user names files to leave out.

## 1. Look at what will go in

```bash
git status --short
git diff --stat
```

- Nothing to commit → say so and stop.
- On a branch other than `main`, or `main` behind `origin/main` (`git fetch origin && git status -sb`) → stop and ask.
  Never force-push, never rebase or reset the user's work. A repo with no `origin`, or an `origin` that answers
  "Repository not found" (the GitHub repo may not exist yet or the credentials lack access) → say so and ask; do not
  create the repo or change the remote on your own.

## 2. Secrets and leftovers scan (never skip)

Hoppy keeps people's screenshots in their browser, so a screenshot or a test picture of a real page must never reach the
repo. Stage, then check the exact list:

```bash
git add -A
git diff --cached --name-only | grep -nE '(^|/)\.env|\.pem$|\.key$|\.crx$|\.zip$|\.log$|(^|/)(dist|node_modules|test-results|playwright-report|\.vscode|\.idea)/|\.DS_Store' || echo "no secrets or leftovers staged"
git diff --cached | grep -nE '(sk-ant-[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|xai-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|xox[bp]-|-----BEGIN [A-Z ]*PRIVATE KEY)' | head
```

- Any hit → `git restore --staged <file>` for it, and tell the user. If it is a real secret in a source file, stop and
  ask before going on. Verify a hit before raising an alarm.
- Also look for files that look accidental: big binaries, **screenshots and `.png` files other than `public/icons/*.png`**,
  scratch scripts, the artist's originals. Only `public/icons/*.png`, `public/mascot/hoppy.svg` (and `hoppy.png` once the
  original is added on purpose) belong. Unstage anything else and say so.

## 3. Checks (all must pass)

```bash
npm run build   # vue-tsc -b && vite build (side panel + background) && vite build -c vite.content.config.ts (select.js)
npm test        # node --test tests/*.test.cjs: Node tests, plus the browser tests when Playwright is set up
```

Run `build` first (the browser tests read `dist/`).

- **Browser tests** (`tests/*.browser.test.cjs`) are part of `npm test` but **skip themselves** unless
  `PLAYWRIGHT_MODULE` and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` (a full Chromium: the headless shell cannot load
  extensions) are set. If set, they ran inside `npm test`: check the output for `skipped 0`. If not, say in the report
  that they were **skipped**, never that they passed. When the pending changes touch `src/background.ts`, `src/select.ts`,
  `src/lib/{capture,messages,shots,image,annotate,clipboard,drag}.ts` or the editor / gallery components and the variables
  are not set, tell the user the browser tests were not run. See the `hoppy-test` skill for how to set them up.
- A UI change (`src/components`, `src/App.vue`, `src/select.ts`, `src/i18n`) → run with `HOPPY_SCREENSHOTS=<a folder outside
  the repo>` and look at the pictures before committing. All four locales (`vi` / `en` / `ja` / `zh`) must have every new
  string (`tests/i18n.test.cjs` checks).
- Tests never touch a real site or the user's browser profile. If a test would, stop.
- A failure → stop. Show the failing test / error, fix it only if the cause is clear and small (and say so), otherwise
  ask. Never commit red, never skip a test to get green.
- `npm run build` rewrites `dist/` (ignored by git); the build must leave `git status` unchanged apart from your
  changes. If it touched a tracked file, say so and include it only if it is expected.
- `tests/manifest.test.cjs` pins the permissions: a new permission needs the test, `README.md` and `PRIVACY.md` changed together.

## 4. Commit

One commit for the batch. Read `git diff --cached` to write it from the actual changes, not from memory. Re-run
`git add -A` first if a check changed tracked files.

- Subject: imperative, ≤ 72 characters, what the user gets ("Keep screenshots in the side panel and mark them up").
- Body: one `- ` bullet per user-visible change or fix (what and why, not file lists), wrapped at ~110 columns, like
  the existing history (`git log -5`). No "What's new" step.
- If the change makes `CLAUDE.md`, `README.md` or `PRIVACY.md` out of date, update them in the same commit before staging.
- End with the attribution line given in the session's system reminder (currently
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`). Never put a model name anywhere else in the message.

```bash
git commit -q -F - <<'MSG'
<subject>

- <change>
- <change>

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
MSG
```

Then re-check the commit itself: `git show --stat HEAD | grep -E '\.env|\.pem$|\.key$|\.crx$|\.zip$|(^|/)dist/|node_modules' || echo clean`.

## 5. Push

```bash
git push origin main
git status -sb | head -1   # expect "## main...origin/main" with nothing ahead
```

Push rejected (remote moved on) or "Repository not found" → stop and ask; don't pull-rebase or recreate anything on your own.

## 6. Report (Vietnamese)

Short: commit hash and subject, what went in (by feature, not file list), the checks with real numbers
(e.g. "build sạch, 89 test, trong đó 29 test trình duyệt đã chạy" or "…bỏ qua vì chưa có Chromium"), anything unstaged
or left out and why.
