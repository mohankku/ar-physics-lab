/* The benchmark runner, for macOS's JavaScriptCore shell (no Node needed).
 * Use bench/run.sh:
 *   bench/run.sh self                 grade every task's reference answer (each should score 1)
 *   bench/run.sh grade attempts.json  grade a model's attempts: [{task, model, part}, ...]
 * Graded results go to bench/runs/ (never committed), one JSON line per attempt. */
globalThis.window = globalThis.window || {};
const [root, mode, file] = arguments;
(async () => {
  const { gradeAttempt, summarize } = await import(root + "/bench/grade.js");
  const tasks = (await import(root + "/bench/tasks.js")).default.slice();
  try { tasks.push(...(await import(root + "/bench/hidden/tasks.js")).default); }
  catch (e) { print("(no hidden tasks: bench/hidden/ is missing; grading the public dev tasks only)"); }

  let attempts;
  if (mode === "self") attempts = tasks.map((t) => ({ task: t.id, model: "reference", part: t.reference }));
  else if (mode === "grade" && file) attempts = JSON.parse(read(file));
  else { print("usage: bench/run.sh self | grade attempts.json"); return; }

  const grades = [], lines = [];
  for (const a of attempts) {
    const task = tasks.find((t) => t.id === a.task);
    if (!task) { print("  ?    no task " + a.task); continue; }
    const g = gradeAttempt(task, a.part);
    grades.push(g);
    lines.push(JSON.stringify({ task: a.task, split: task.split, model: a.model, reward: g.reward, allPass: g.allPass, ownFrac: g.ownFrac, hiddenFrac: g.hiddenFrac,
      shape: g.shape, iface: g.iface, own: g.own && g.own.checks.filter((c) => c.level !== "pass"), hidden: g.hidden, ms: g.ms, part: a.part }));
    print((g.allPass ? "  ALL  " : "  ---  ") + task.split.padEnd(8) + a.task.padEnd(16) + (a.model || "").padEnd(12) + "reward " + g.reward.toFixed(3) + "  (" + g.ms + " ms)");
    for (const s of g.shape) print("         shape: " + s);
    for (const s of g.iface) print("         interface: " + s);
    if (g.own) for (const c of g.own.checks.filter((c) => c.level === "fail")) print("         own: " + c.say);
    for (const h of g.hidden.filter((h) => !h.pass)) print("         hidden: " + h.says + " — " + h.why);
  }
  const sum = summarize(grades, tasks);
  print("");
  for (const s of Object.keys(sum)) print(s.padEnd(8) + " all-pass " + (sum[s].allPassRate * 100).toFixed(1) + "%  mean reward " + sum[s].meanReward.toFixed(3) + "  (" + sum[s].n + ")");
  const out = root + "/bench/runs/" + (mode === "self" ? "self" : file.split("/").pop().replace(/\.json$/, "")) + ".graded.jsonl";
  writeFile(out, lines.join("\n") + "\n");
  print("\nwrote " + out);
})().catch((e) => print("ERROR " + e + "\n" + e.stack));
