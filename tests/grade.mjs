// Writes grading.json of each run from a short list of grades. Usage: node grade.mjs <iteration folder>/grades.json
// grades.json: { "<case>": { "<configuration>": [ [true, "evidence"], … in the order of the assertions ] } }
import fs from "node:fs";
import path from "node:path";
const file = path.resolve(process.argv[2]);
for (const [name, configs] of Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))) {
  const { assertions } = JSON.parse(fs.readFileSync(path.join(path.dirname(file), name, "eval_metadata.json"), "utf8"));
  for (const [config, grades] of Object.entries(configs)) {
    if (grades.length !== assertions.length) throw new Error(`${name} ${config}: ${grades.length} grades for ${assertions.length} assertions`);
    const expectations = assertions.map((text, i) => ({ text, passed: grades[i][0], evidence: grades[i][1] }));
    const passed = expectations.filter((e) => e.passed).length;
    const summary = { passed, failed: expectations.length - passed, total: expectations.length, pass_rate: Number((passed / expectations.length).toFixed(4)) };
    fs.writeFileSync(path.join(path.dirname(file), name, config, "grading.json"), JSON.stringify({ expectations, summary }, null, 2) + "\n");
    console.log(name, config, `${passed}/${expectations.length}`);
  }
}
