import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { codeFingerprint, fingerprint, normalizeRust } from "./tracker-evidence.mjs";

const AUDITS_PATH = new URL("./tracker-audits.json", import.meta.url);

function parseArgs(argv) {
  const opts = { checkout: null, category: null, diff: false, restamp: false, restampEntries: new Set(), json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--diff") opts.diff = true;
    else if (arg === "--restamp") opts.restamp = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--category") opts.category = argv[++i];
    else if (arg === "--restamp-entry") opts.restampEntries.add(argv[++i]);
    else if (!arg.startsWith("-") && !opts.checkout) opts.checkout = arg;
    else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(1);
    }
  }
  if (!opts.checkout) {
    console.error("usage: node scripts/triage-tracker.mjs <pumpkin-checkout> [--category <id>] [--diff] [--restamp] [--restamp-entry <cat:id>] [--json]");
    process.exit(1);
  }
  return opts;
}

function git(cwd, args) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

function classifyFile(checkout, commit, file) {
  const fullPath = path.join(checkout, file.source);
  if (!fs.existsSync(fullPath)) return { state: "missing", source: file.source };

  const currentRaw = fingerprint(fullPath);
  const currentCode = codeFingerprint(fullPath);
  if (currentRaw === file.sha256) return { state: "current", source: file.source, currentRaw, currentCode };
  if (file.codeSha256 && currentCode === file.codeSha256) {
    return { state: "formatting", source: file.source, currentRaw, currentCode };
  }

  // Fallback for legacy audits without codeSha256: compare normalized Rust at audit.commit.
  const oldText = git(checkout, ["show", `${commit}:${file.source}`]);
  if (oldText !== null) {
    const newText = fs.readFileSync(fullPath, "utf8");
    if (normalizeRust(oldText) === normalizeRust(newText)) {
      return { state: "formatting", source: file.source, currentRaw, currentCode };
    }
  }

  const stat = git(checkout, ["diff", "--shortstat", `${commit}..HEAD`, "--", file.source])?.trim() ?? "";
  return { state: "substantive", source: file.source, currentRaw, currentCode, stat };
}

const opts = parseArgs(process.argv.slice(2));
const head = git(opts.checkout, ["rev-parse", "HEAD"])?.trim();
if (!head) {
  console.error(`Not a git checkout: ${opts.checkout}`);
  process.exit(1);
}

const audits = JSON.parse(fs.readFileSync(AUDITS_PATH, "utf8"));
const results = { current: [], formatting: [], substantive: [], missing: [] };
let restamped = 0;
let backfilled = 0;

for (const [key, audit] of Object.entries(audits.entries)) {
  if (opts.category && !key.startsWith(`${opts.category}:`)) continue;

  const files = audit.files.map((file) => classifyFile(opts.checkout, audit.commit, file));
  const hasMissing = files.some((f) => f.state === "missing");
  const hasSubstantive = files.some((f) => f.state === "substantive");
  const hasFormatting = files.some((f) => f.state === "formatting");

  const bucket = hasMissing ? "missing" : hasSubstantive ? "substantive" : hasFormatting ? "formatting" : "current";
  results[bucket].push({ key, status: audit.status, commit: audit.commit, files });

  const shouldRestamp =
    (opts.restamp && bucket === "formatting") ||
    (opts.restampEntries.has(key) && !hasMissing);

  if (shouldRestamp) {
    audit.commit = head;
    audit.files = audit.files.map((file, i) => ({
      source: file.source,
      sha256: files[i].currentRaw,
      codeSha256: files[i].currentCode,
    }));
    restamped++;
  } else if (opts.restamp && bucket === "current") {
    let changed = false;
    audit.files = audit.files.map((file, i) => {
      if (file.codeSha256 === files[i].currentCode) return file;
      changed = true;
      return { source: file.source, sha256: file.sha256, codeSha256: files[i].currentCode };
    });
    if (changed) backfilled++;
  }
}

if (restamped > 0 || backfilled > 0) {
  fs.writeFileSync(AUDITS_PATH, JSON.stringify(audits, null, 2) + "\n");
}

if (opts.json) {
  console.log(
    JSON.stringify(
      {
        head,
        counts: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.length])),
        restamped,
        backfilled,
        missing: results.missing.map((r) => ({ key: r.key, files: r.files.filter((f) => f.state === "missing").map((f) => f.source) })),
        formatting: results.formatting.map((r) => r.key),
        substantive: results.substantive.map((r) => ({
          key: r.key,
          status: r.status,
          files: r.files.filter((f) => f.state === "substantive").map((f) => ({ source: f.source, stat: f.stat })),
        })),
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

console.log(`Pumpkin HEAD: ${head.slice(0, 7)}`);
console.log(
  `Audits: ${results.current.length} current, ${results.formatting.length} formatting-only, ${results.substantive.length} substantive, ${results.missing.length} missing`,
);
if (restamped || backfilled) {
  console.log(`Updated tracker-audits.json: ${restamped} restamped, ${backfilled} backfilled with codeSha256`);
}

if (results.missing.length) {
  console.log("\nMissing files:");
  for (const r of results.missing) {
    const missing = r.files.filter((f) => f.state === "missing").map((f) => f.source);
    console.log(`  ${r.key} (${r.status}): ${missing.join(", ")}`);
  }
}

if (results.formatting.length) {
  console.log("\nFormatting / comment-only changes (safe to --restamp):");
  for (const r of results.formatting) {
    console.log(`  ${r.key} (${r.status})`);
  }
}

if (results.substantive.length) {
  console.log("\nSubstantive code changes:");
  for (const r of results.substantive) {
    const changed = r.files.filter((f) => f.state === "substantive");
    console.log(`  ${r.key} (${r.status}, audited at ${r.commit.slice(0, 7)}):`);
    for (const f of changed) {
      console.log(`    - ${f.source}${f.stat ? ` (${f.stat})` : ""}`);
    }
    if (opts.diff) {
      for (const f of changed) {
        const patch = git(opts.checkout, ["diff", "-w", "--unified=2", `${r.commit}..HEAD`, "--", f.source]);
        if (patch) console.log(patch.trimEnd());
      }
    }
  }
}
