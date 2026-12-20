import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const STATUSES = ["done", "partial", "planned", "unknown"];

export function sourceRoot(checkout) {
  for (const root of ["crates/pumpkin-core/src", "crates/pumpkin/src"]) {
    if (["entity", "block/blocks", "item/items", "command/commands"].every((dir) => fs.existsSync(path.join(checkout, root, dir)))) return root;
  }
  throw new Error("Unsupported Pumpkin source layout: expected entity, block, item and command directories in pumpkin-core or pumpkin.");
}

export function fingerprint(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/**
 * Strips Rust comments (// and nested /* ... *\/) outside string/raw-string literals
 * and normalizes whitespace so formatting or doc-comment edits do not invalidate audits.
 */
export function normalizeRust(source) {
  const DELIMS = new Set(["{", "}", "(", ")", "[", "]", ";", ","]);
  let out = "";
  let i = 0;
  const n = source.length;
  const pushSpace = () => {
    if (out.length > 0 && !out.endsWith(" ") && !DELIMS.has(out[out.length - 1])) out += " ";
  };
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < n && source[i] !== "\n") i++;
      pushSpace();
      continue;
    }

    // Nested block comment
    if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (source[i] === "/" && source[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (source[i] === "*" && source[i + 1] === "/") {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      pushSpace();
      continue;
    }

    // Raw string literal: r"...", r#"..."#, br#"..."#
    if ((ch === "r" || (ch === "b" && next === "r")) && (i === 0 || !/[A-Za-z0-9_]/.test(source[i - 1]))) {
      let j = ch === "b" ? i + 2 : i + 1;
      let hashes = 0;
      while (j < n && source[j] === "#") {
        hashes++;
        j++;
      }
      if (j < n && source[j] === '"') {
        out += source.slice(i, j + 1);
        i = j + 1;
        const closing = '"' + "#".repeat(hashes);
        const end = source.indexOf(closing, i);
        if (end === -1) {
          out += source.slice(i);
          break;
        }
        out += source.slice(i, end + closing.length);
        i = end + closing.length;
        continue;
      }
    }

    // Regular string literal
    if (ch === '"') {
      out += ch;
      i++;
      while (i < n) {
        const c = source[i];
        out += c;
        i++;
        if (c === "\\" && i < n) {
          out += source[i];
          i++;
        } else if (c === '"') {
          break;
        }
      }
      continue;
    }

    // Collapse whitespace runs
    if (/\s/.test(ch)) {
      while (i < n && /\s/.test(source[i])) i++;
      pushSpace();
      continue;
    }

    if (DELIMS.has(ch) && out.endsWith(" ")) out = out.slice(0, -1);
    out += ch;
    i++;
  }
  return out.trim();
}

export function codeFingerprint(file) {
  const text = fs.readFileSync(file, "utf8");
  return createHash("sha256").update(normalizeRust(text)).digest("hex");
}

// Only collect constants inside ids() declarations, never ingredients or attack items.
// Dynamic tag expansion is deliberately omitted rather than guessed from a tag name.
export function declaredIds(text, kind) {
  const ids = new Set();
  for (const match of text.matchAll(/fn ids\(\)[^{]*\{/g)) {
    let depth = 1;
    let end = match.index + match[0].length;
    const start = end;
    while (end < text.length && depth) {
      if (text[end] === "{") depth++;
      if (text[end] === "}") depth--;
      end++;
    }
    for (const id of text.slice(start, end).matchAll(new RegExp(`\\b${kind}::([A-Z][A-Z0-9_]*)\\b`, "g"))) ids.add(`minecraft:${id[1].toLowerCase()}`);
  }
  if (kind === "Block") for (const id of text.matchAll(/#\[pumpkin_block\("([^"]+)"\)\]/g)) ids.add(id[1]);
  return [...ids];
}

// A file, a registry entry, or a missing TODO is discovery evidence, not a parity review.
export function assess(entry, audit, checkout, previous, previousCommit) {
  const result = { ...entry, status: "unknown" };
  delete result.items;
  delete result.note;
  result.note = entry.source
    ? "Implementation source found. Behaviour has not been reviewed for this snapshot."
    : "No dedicated implementation source identified. This does not establish that the feature is missing.";
  if (!audit) {
    if (!previous || !STATUSES.includes(previous.status) || !/^[a-f0-9]{40}$/.test(previousCommit ?? "")) return result;
    return {
      ...result, status: previous.status, ...(previous.note && { note: previous.note }),
      ...(previous.items?.length && { items: previous.items }),
      review: { commit: previousCommit, scope: "Previous tracker assessment; not revalidated against the current snapshot.", current: false },
    };
  }
  if (!STATUSES.includes(audit.status) || audit.status === "unknown" || !/^[a-f0-9]{40}$/.test(audit.commit) || !audit.scope || !audit.note || !audit.files?.length || !audit.evidence?.length) {
    throw new Error(`Invalid audit for ${entry.id}: status, commit, scope, note, files and evidence are required.`);
  }
  for (const file of audit.files) {
    if (
      !file.source ||
      !/^[a-f0-9]{64}$/.test(file.sha256) ||
      (file.codeSha256 !== undefined && !/^[a-f0-9]{64}$/.test(file.codeSha256)) ||
      path.isAbsolute(file.source) ||
      file.source.split("/").includes("..")
    ) {
      throw new Error(`Invalid audit source for ${entry.id}`);
    }
  }
  for (const evidence of audit.evidence) {
    if (!evidence.label || !audit.files.some((file) => file.source === evidence.source) || !Number.isInteger(evidence.line) || evidence.line < 1) throw new Error(`Invalid audit evidence for ${entry.id}`);
  }
  const missing = [];
  const changed = [];
  for (const file of audit.files) {
    const fullPath = path.join(checkout, file.source);
    if (!fs.existsSync(fullPath)) {
      missing.push(file.source);
      continue;
    }
    const rawMatch = fingerprint(fullPath) === file.sha256;
    const codeMatch = file.codeSha256 ? codeFingerprint(fullPath) === file.codeSha256 : false;
    if (!rawMatch && !codeMatch) changed.push(file.source);
  }
  if (missing.length) {
    result.note = "The reviewed source file is no longer present. The previous assessment needs a new review.";
    result.review = { commit: audit.commit, scope: audit.scope, current: false, changedFiles: [...missing, ...changed] };
    return result;
  }
  if (changed.length) {
    return {
      ...result,
      status: audit.status,
      note: audit.note,
      ...(audit.items?.length && { items: audit.items }),
      review: { commit: audit.commit, scope: audit.scope, current: false, changedFiles: changed },
    };
  }
  return { ...result, status: audit.status, note: audit.note, ...(audit.items?.length && { items: audit.items }), review: { commit: audit.commit, scope: audit.scope, current: true }, evidence: audit.evidence };
}
