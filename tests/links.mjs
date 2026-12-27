// Every relative link and #anchor in the skill must lead somewhere; every `scripts/…` and `assets/…` named must exist.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(process.argv[2]);
const files = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".md") && files.push(path.join(d, e.name))));
walk(root);
const slug = (h) => h.trim().toLowerCase().replace(/[`*_]/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");
const anchors = (f) => fs.readFileSync(f, "utf8").replace(/^```[\s\S]*?^```/gm, "").split("\n").filter((l) => /^#{1,6}\s/.test(l)).map((l) => slug(l.replace(/^#+\s+/, "")));
let bad = 0, links = 0;
const say = (f, m) => { bad += 1; console.log(`${path.relative(root, f)}: ${m}`); };
for (const f of files) {
  const text = fs.readFileSync(f, "utf8").replace(/^```[\s\S]*?^```/gm, "");
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(m[1])) continue;
    links += 1;
    const [p, a] = m[1].split("#");
    const target = p ? path.resolve(path.dirname(f), decodeURI(p)) : f;
    if (!fs.existsSync(target)) say(f, `broken link ${m[1]}`);
    else if (a && target.endsWith(".md") && !anchors(target).includes(a)) say(f, `no heading for ${m[1]}`);
  }
  for (const m of text.matchAll(/`((?:scripts|assets|references|interview)\/[\w./<>-]+)/g)) if (!/[<>]/.test(m[1]) && !fs.existsSync(path.join(root, m[1]))) say(f, `names ${m[1]}, which does not exist`);
}
const skills = files.filter((f) => path.basename(f) === "SKILL.md");
console.log(`${files.length} files, ${links} links, ${bad} problems, SKILL.md files: ${skills.length}`);
const words = (f) => fs.readFileSync(f, "utf8").split(/\s+/).length;
for (const f of files) console.log(String(words(f)).padStart(6), "words", path.relative(root, f));
process.exitCode = bad || skills.length !== 1 ? 1 : 0;
