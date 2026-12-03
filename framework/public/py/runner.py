"""Test runners shared by the in-browser Pyodide worker and the local content check.

Exercises: tests.py defines test_* functions using plain asserts.
Labs: tests.py defines unittest.TestCase classes (run locally; they need torch).
"""
import io
import traceback
import unittest


def _short_traceback() -> str:
    # Drop the runner's own frames so learners see their code and the failing assert.
    return traceback.format_exc(limit=-2)


def run_exercise(code: str, tests: str) -> list[dict]:
    namespace: dict = {"__name__": "__exercise__"}
    try:
        exec(compile(code, "<your code>", "exec"), namespace)
    except BaseException:
        return [{"name": "Your code runs", "passed": False, "error": _short_traceback()}]
    before = set(namespace)
    try:
        exec(compile(tests, "<tests>", "exec"), namespace)
    except BaseException:
        return [{"name": "Test file loads", "passed": False, "error": _short_traceback()}]
    results = []
    for name, fn in list(namespace.items()):
        if name in before or not name.startswith("test_") or not callable(fn):
            continue
        label = (fn.__doc__ or name[5:].replace("_", " ")).strip()
        try:
            fn()
            results.append({"name": label, "passed": True})
        except BaseException:
            results.append({"name": label, "passed": False, "error": _short_traceback()})
    if not results:
        results.append({"name": "Tests found", "passed": False, "error": "tests.py defines no test_* functions"})
    return results


def run_lab(code: str, tests: str) -> dict:
    namespace: dict = {"__name__": "__lab__"}
    exec(compile(code, "<lab code>", "exec"), namespace)
    exec(compile(tests, "<lab tests>", "exec"), namespace)
    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    for value in list(namespace.values()):
        if isinstance(value, type) and issubclass(value, unittest.TestCase) and value is not unittest.TestCase:
            suite.addTests(loader.loadTestsFromTestCase(value))
    stream = io.StringIO()
    result = unittest.TextTestRunner(stream=stream, verbosity=0).run(suite)
    return {
        "tests": result.testsRun,
        "failed": len(result.failures) + len(result.errors),
        "log": stream.getvalue(),
    }
