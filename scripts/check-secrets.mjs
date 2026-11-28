#!/usr/bin/env node
/**
 * Secret scan. Never prints a secret value, only where a problem is.
 *
 * 1. No real key from .env.local appears in tracked files, git history or
 *    the browser bundle (.next/static, after `npm run build`).
 * 2. No well-known key patterns in tracked files.
 * 3. .env.local is ignored by git; no secret uses the NEXT_PUBLIC_ prefix.
 *
 * Usage: node scripts/check-secrets.mjs   (exit code 1 on any problem)
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const problems = [];
const passes = [];
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

// Real key values from .env.local (only long-ish values count as secrets).
const secrets = [];
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(
      /^\s*([A-Z0-9_]*(?:KEY|SECRET|TOKEN)[A-Z0-9_]*)\s*=\s*"?([^"#\s]+)"?/,
    );
    if (m && m[2].length >= 12) secrets.push({ name: m[1], value: m[2] });
  }
}

const PATTERNS = [
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
  ["Anthropic key", /sk-ant-[0-9A-Za-z_-]{20,}/],
  ["OpenAI-style key", /\bsk-(?:proj-)?[0-9A-Za-z_-]{32,}/],
  ["Private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

// 1a + 2. Tracked files.
const tracked = git("ls-files").split("\n").filter(Boolean);
let trackedHits = 0;
for (const file of tracked) {
  if (!existsSync(file) || statSync(file).size > 2_000_000) continue;
  const text = readFileSync(file, "utf8");
  for (const s of secrets) {
    if (text.includes(s.value)) {
      problems.push(`${s.name} value found in tracked file ${file}`);
      trackedHits++;
    }
  }
  for (const [label, re] of PATTERNS) {
    if (re.test(text)) {
      problems.push(`${label} pattern in tracked file ${file}`);
      trackedHits++;
    }
  }
}
if (trackedHits === 0)
  passes.push(`No keys or key patterns in ${tracked.length} tracked files`);

// 1b. Git history (every commit's content).
if (secrets.length) {
  const history = git("log", "--all", "-p", "--no-color");
  const leaked = secrets.filter((s) => history.includes(s.value));
  for (const s of leaked) problems.push(`${s.name} value found in git history`);
  if (!leaked.length) passes.push("No real key values anywhere in git history");
}

// 1c. Browser bundle.
const STATIC = join(".next", "static");
if (existsSync(STATIC)) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(STATIC);
  let bundleHits = 0;
  for (const p of files) {
    const text = readFileSync(p, "utf8");
    for (const s of secrets) {
      if (text.includes(s.value)) {
        problems.push(`${s.name} value found in browser file ${p}`);
        bundleHits++;
      }
    }
    for (const name of secrets.map((s) => s.name)) {
      if (text.includes(name)) {
        problems.push(`${name} is referenced in browser file ${p}`);
        bundleHits++;
      }
    }
    for (const [label, re] of PATTERNS) {
      if (re.test(text)) {
        problems.push(`${label} pattern in browser file ${p}`);
        bundleHits++;
      }
    }
  }
  if (!bundleHits)
    passes.push(`No keys in the ${files.length} files sent to the browser`);
} else {
  problems.push(
    "No build found: run `npm run build` first to scan the browser bundle",
  );
}

// 3. Git ignore + NEXT_PUBLIC_ secrets.
try {
  git("check-ignore", "-q", ".env.local");
  passes.push(".env.local is ignored by git");
} catch {
  problems.push(".env.local is NOT ignored by git");
}
const publicSecret = tracked.filter((f) => {
  if (!existsSync(f) || !/\.(ts|tsx|js|mjs|json|example)$/.test(f))
    return false;
  return /NEXT_PUBLIC_[A-Z0-9_]*(KEY|SECRET|TOKEN)/.test(
    readFileSync(f, "utf8"),
  );
});
if (publicSecret.length)
  problems.push(`NEXT_PUBLIC_ secret name in: ${publicSecret.join(", ")}`);
else passes.push("No secret uses the NEXT_PUBLIC_ prefix");

for (const p of passes) console.log(`PASS  ${p}`);
for (const p of problems) console.log(`FAIL  ${p}`);
console.log(
  `\n${problems.length ? "Secret scan FAILED" : "Secret scan passed"} (${secrets.length} keys from .env.local checked, values never printed)`,
);
process.exit(problems.length ? 1 : 0);
