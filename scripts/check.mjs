import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { Script } from "node:vm";
const root = path.resolve(import.meta.dirname, ".."),
  site = path.join(root, "site");
let count = 0;
const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(p);
  }
}
walk(site);
for (const file of files.filter((f) => /\.(html|css)$/.test(f))) {
  const s = fs.readFileSync(file, "utf8");
  for (const m of s.matchAll(
    /(?:src|href)=["']([^"']+)["']|url\(["']?([^\s)'";]+)["']?\)/g,
  )) {
    const value = m[1] || m[2];
    if (!value || /^(#|[a-z]+:|\/\/)/i.test(value)) continue;
    const clean = decodeURIComponent(value.split(/[?#]/)[0]);
    if (!clean || clean.startsWith("#")) continue;
    const target = clean.startsWith("/")
      ? path.join(site, clean)
      : path.resolve(path.dirname(file), clean);
    assert.ok(
      fs.existsSync(target),
      `Missing asset: ${path.relative(site, file)} → ${value}`,
    );
    count++;
  }
}
assert.ok(
  !files.some((p) =>
    /\.env|\.pem|\.key$|source-catalog|server\.cjs/.test(path.basename(p)),
  ),
  "Private project file found in public output",
);
const page = fs.readFileSync(path.join(site, "index.html"), "utf8");
assert.ok(page.includes("<title>"));
for (const script of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(script[1]);
console.log("Passed local asset checks:", count);
