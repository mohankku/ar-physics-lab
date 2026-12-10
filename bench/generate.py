"""Have Claude write a part for each benchmark task, and record every attempt.

For each task, Claude gets the part format (bench/prompt.md) with the public
dev tasks as worked examples, then the teacher's request and the interface the
lab needs. It submits a part with the submit_part tool; the lab answers with
its public checks (bench/run.sh check: never a hidden check), and Claude may
repair and resubmit, up to --rounds times. Every submission is recorded, with
its feedback, so the runs double as training data.

    bench/.venv/bin/python bench/generate.py --name baseline
    bench/run.sh grade bench/runs/baseline.json        # the hidden grade

Needs credentials: `ant auth login`, or ANTHROPIC_API_KEY. --fake runs the
whole loop without calling the API, to test it.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUN = os.path.join(ROOT, "bench", "run.sh")

SUBMIT_TOOL = {
    "name": "submit_part",
    "description": "Submit the part (the JSON object described in the instructions) to the lab. "
                   "The lab runs it and answers with what failed or needs attention.",
    "input_schema": {
        "type": "object",
        "properties": {"part": {"type": "object", "description": "The part, exactly in the physics-lab/part@1 format."}},
        "required": ["part"],
    },
    # Streaming: let a large part arrive as it is written. The input is then not
    # validated by the API, so it is checked here before use.
    "eager_input_streaming": True,
}

# USD per million tokens, Claude Opus 5.5: input, output, cache write (5 min), cache read.
PRICES = {"claude-opus-5-5": (4.00, 20.00, 5.00, 0.20)}


def run_js(*args):
    out = subprocess.run([RUN, *args], capture_output=True, text=True, timeout=600)
    if out.returncode != 0:
        raise RuntimeError("bench/run.sh failed: " + out.stderr[-2000:])
    return out.stdout


def brief():
    path = os.path.join(ROOT, "bench", "runs", "brief.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    run_js("brief", path)
    with open(path) as f:
        return json.load(f)


def check(task_id, part):
    """The lab's public feedback on one part: {ok, feedback: [..]}."""
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(part, f)
        path = f.name
    try:
        return json.loads(run_js("check", task_id, path).strip().splitlines()[-1])
    finally:
        os.unlink(path)


def system_prompt(b):
    with open(os.path.join(ROOT, "bench", "prompt.md")) as f:
        text = f.read()
    for ex in b["examples"]:
        text += ("\n\n# Worked example: " + ex["id"] + "\n\nThe teacher asked: " + ex["prompt"] +
                 "\n\nInterface: " + json.dumps(ex["interface"]) + "\n\nA part that passes:\n\n```json\n" +
                 json.dumps(ex["part"], indent=1) + "\n```")
    return text


def request_text(task):
    return ("A teacher asks: " + task["prompt"] + "\n\nThe interface the lab needs (use exactly these names and units; "
            "your input ranges must cover these): " + json.dumps(task["interface"]) +
            "\n\nWrite the part and submit it with submit_part.")


def feedback_text(fb):
    if fb["ok"]:
        return "The part passes the lab's checks." + ("\nStill worth attention:\n- " + "\n- ".join(fb["feedback"]) if fb["feedback"] else "")
    return "The part does not pass yet. Fix these and submit it again:\n- " + "\n- ".join(fb["feedback"])


class TurnError(Exception):
    """An API call that failed after the SDK's own retries."""


class FakeClient:
    """Stands in for the API: submits the spring example as-is to any task, to test the loop."""

    def __init__(self, b):
        self.part = b["examples"][0]["part"]
        self.n = 0

    def turn(self, **_):
        from types import SimpleNamespace as NS
        self.n += 1
        block = NS(type="tool_use", id="toolu_fake_%d" % self.n, name="submit_part", input={"part": self.part})
        usage = NS(input_tokens=0, output_tokens=0, cache_creation_input_tokens=0, cache_read_input_tokens=0)
        return NS(content=[block], stop_reason="tool_use", model="fake", usage=usage, stop_details=None)


class Claude:
    def __init__(self, model, effort):
        import anthropic
        self.anthropic = anthropic
        self.client = anthropic.Anthropic()
        self.model, self.effort = model, effort

    def turn(self, system, messages):
        a = self.anthropic
        try:
            return self._turn(system, messages)
        except a.RateLimitError as e:
            raise TurnError("rate limited (429) after retries: " + str(e)[:300])
        except a.AuthenticationError as e:
            raise TurnError("not signed in: run `ant auth login` or set ANTHROPIC_API_KEY (" + str(e)[:200] + ")")
        except a.APIStatusError as e:
            raise TurnError("API error %s: %s" % (e.status_code, str(e)[:300]))
        except a.APIConnectionError as e:
            raise TurnError("could not reach the API: " + str(e)[:300])

    def _turn(self, system, messages):
        # Streaming, since a part plus thinking can be long. Thinking is always on
        # for this model; effort sets its depth. The big, stable system prompt is
        # cached. Refusal fallbacks are on: the served model is recorded per turn.
        with self.client.beta.messages.stream(
            model=self.model,
            max_tokens=64000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": self.effort},
            system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            tools=[SUBMIT_TOOL],
            tool_choice={"type": "auto"},
            messages=messages,
        ) as stream:
            return stream.get_final_message()


def attempt_task(client, system, task, rounds, log):
    messages = [{"role": "user", "content": request_text(task)}]
    submissions, turns = [], []
    nudged = False
    while len(submissions) <= rounds:
        t0 = time.time()
        try:
            r = client.turn(system=system, messages=messages)
        except TurnError as e:  # ends this task; recorded, not retried here (the SDK already retried)
            turns.append({"error": str(e)})
            log("    " + str(e))
            break
        u = r.usage
        turns.append({"model": r.model, "stop": r.stop_reason, "s": round(time.time() - t0, 1),
                      "in": u.input_tokens, "out": u.output_tokens,
                      "cache_write": u.cache_creation_input_tokens or 0, "cache_read": u.cache_read_input_tokens or 0})
        if r.stop_reason == "refusal":
            turns[-1]["refusal"] = str(getattr(r, "stop_details", None))
            break
        if r.stop_reason == "max_tokens":
            break
        uses = [blk for blk in r.content if blk.type == "tool_use" and blk.name == "submit_part"]
        # Pass every block back unchanged, thinking included.
        messages.append({"role": "assistant", "content": r.content})
        if not uses:
            if nudged:
                break
            nudged = True
            messages.append({"role": "user", "content": "Please submit the part with the submit_part tool."})
            continue
        results, passed = [], False
        for use in uses:
            part = use.input.get("part") if isinstance(use.input, dict) else None
            if not isinstance(part, dict):
                fb = {"ok": False, "feedback": ["fail: submit_part needs {\"part\": {...}}, a JSON object"]}
            else:
                fb = check(task["id"], part)
            submissions.append({"round": len(submissions), "part": part, "ok": fb["ok"], "feedback": fb["feedback"]})
            log("    round %d: %s (%d notes)" % (len(submissions) - 1, "passes" if fb["ok"] else "fails", len(fb["feedback"])))
            passed = passed or fb["ok"]
            results.append({"type": "tool_result", "tool_use_id": use.id, "content": feedback_text(fb), "is_error": not fb["ok"]})
        if passed:
            break
        messages.append({"role": "user", "content": results})
    return submissions, turns


def cost(turns, model):
    p = PRICES.get(model)
    if not p:
        return None
    return sum(t.get("in", 0) * p[0] + t.get("out", 0) * p[1] + t.get("cache_write", 0) * p[2] + t.get("cache_read", 0) * p[3]
               for t in turns) / 1e6


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--name", default="baseline", help="run name: writes bench/runs/NAME.json and NAME.log.jsonl")
    ap.add_argument("--splits", default="train,heldout", help="which tasks (dev tasks are the worked examples)")
    ap.add_argument("--tasks", default="", help="only these task ids, comma-separated")
    ap.add_argument("--model", default="claude-opus-5-5")
    ap.add_argument("--effort", default="high", choices=["low", "medium", "high", "xhigh", "max"])
    ap.add_argument("--rounds", type=int, default=3, help="repairs allowed after the first submission")
    ap.add_argument("--fake", action="store_true", help="test the loop without calling the API")
    a = ap.parse_args()

    b = brief()
    splits = set(a.splits.split(","))
    tasks = [t for t in b["tasks"] if t["split"] in splits and (not a.tasks or t["id"] in a.tasks.split(","))]
    if not tasks:
        sys.exit("No tasks: are the hidden tasks in bench/hidden/?")
    system = system_prompt(b)
    client = FakeClient(b) if a.fake else Claude(a.model, a.effort)
    model = "fake" if a.fake else a.model
    log = lambda s: print(s, flush=True)
    log("%d tasks, %s at effort %s, up to %d repairs" % (len(tasks), model, a.effort, a.rounds))

    attempts, records = [], []
    for task in tasks:
        log("  %s (%s)" % (task["id"], task["split"]))
        subs, turns = attempt_task(client, system, task, a.rounds, log)
        final = next((s for s in subs if s["ok"]), subs[-1] if subs else None)
        if final and isinstance(final["part"], dict):
            attempts.append({"task": task["id"], "model": model, "part": final["part"], "rounds": len(subs)})
        records.append({"task": task["id"], "split": task["split"], "model": model, "effort": a.effort,
                        "submissions": subs, "turns": turns, "cost_usd": cost(turns, a.model)})

    runs = os.path.join(ROOT, "bench", "runs")
    with open(os.path.join(runs, a.name + ".json"), "w") as f:
        json.dump(attempts, f)
    with open(os.path.join(runs, a.name + ".log.jsonl"), "w") as f:
        for r in records:
            f.write(json.dumps(r) + "\n")
    total = sum(r["cost_usd"] or 0 for r in records)
    log("\n%d of %d tasks have a part; about $%.2f. Grade with:\n  bench/run.sh grade %s" %
        (len(attempts), len(tasks), total, os.path.join(runs, a.name + ".json")))


if __name__ == "__main__":
    main()
