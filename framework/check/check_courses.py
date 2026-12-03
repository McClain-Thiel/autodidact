"""Content check: every exercise and lab starter must fail its tests and every solution must pass.

Reads the compiled bundles from framework/generated (run `npm run content` first).
Labs that import torch need PyTorch in the active Python; pass --skip-labs to check exercises only.
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "framework/public/py"))
from runner import run_exercise, run_lab  # noqa: E402


def check_exercises(course: dict) -> list[str]:
    problems = []
    for ex_id, ex in course["exercises"].items():
        solution = run_exercise(ex["solution"], ex["tests"])
        failed = [r for r in solution if not r["passed"]]
        if failed:
            problems.append(f"{course['id']}/exercises/{ex_id}: solution fails: " + "; ".join(
                f"{r['name']}: {r.get('error', '').strip().splitlines()[-1] if r.get('error') else ''}" for r in failed))
        starter = run_exercise(ex["starter"], ex["tests"])
        if all(r["passed"] for r in starter):
            problems.append(f"{course['id']}/exercises/{ex_id}: starter already passes every test")
    return problems


def check_labs(course: dict) -> list[str]:
    problems = []
    for lab_id, lab in course["labs"].items():
        solution = run_lab(lab["solution"], lab["tests"])
        if solution["tests"] == 0 or solution["failed"]:
            problems.append(f"{course['id']}/labs/{lab_id}: solution fails {solution['failed']}/{solution['tests']} tests\n{solution['log']}")
        try:
            starter = run_lab(lab["starter"], lab["tests"])
        except Exception as error:
            # A starter that crashes on load is a failing starter, which is what a lab wants.
            print(f"{course['id']}/labs/{lab_id}: starter crashes on load ({type(error).__name__}); counts as failing")
            continue
        if starter["failed"] == 0:
            problems.append(f"{course['id']}/labs/{lab_id}: starter already passes every test")
    return problems


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-labs", action="store_true")
    args = parser.parse_args()

    bundles = sorted((ROOT / "framework/generated/courses").glob("*.json"))
    if not bundles:
        sys.exit("No compiled courses found. Run `npm run content` first.")
    courses = [json.loads(path.read_text()) for path in bundles]

    # Only demand PyTorch when some lab actually imports it, so torch-free courses check on a bare Python.
    uses_torch = any(re.search(r"^\s*(import|from)\s+torch\b", lab["solution"] + lab["tests"], re.M)
                     for course in courses for lab in course["labs"].values())
    if uses_torch and not args.skip_labs:
        try:
            import torch  # noqa: F401
        except ImportError:
            sys.exit("PyTorch is not installed in this Python, so labs cannot be checked. "
                     "Install torch or run with --skip-labs.")

    problems = []
    for course in courses:
        problems += check_exercises(course)
        if args.skip_labs:
            print(f"{course['id']}: labs SKIPPED (--skip-labs)")
        else:
            problems += check_labs(course)
        print(f"{course['id']}: checked {len(course['exercises'])} exercises"
              + ("" if args.skip_labs else f", {len(course['labs'])} labs"))
    if problems:
        print(f"\n{len(problems)} problem(s):", *problems, sep="\n- ")
        sys.exit(1)
    print("All starters fail and all solutions pass.")


if __name__ == "__main__":
    main()
