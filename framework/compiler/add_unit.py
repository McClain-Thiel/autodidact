"""Authoring helper: append sessions to a unit in a course manifest (creating the unit at the end if needed).

Usage: python3 framework/compiler/add_unit.py <content>/<course>/course.yaml "Unit title" session-id [session-id ...]
"""
import sys
from pathlib import Path

import yaml

path, title, ids = Path(sys.argv[1]), sys.argv[2], sys.argv[3:]
text = path.read_text()
header = "".join(line + "\n" for line in text.splitlines()[:3] if line.startswith("#"))
course = yaml.safe_load(text)
unit = next((u for u in course["units"] if u["title"] == title), None)
if unit is None:
    course["units"].append({"title": title, "sessions": []})
    unit = course["units"][-1]
unit["sessions"] += [i for i in ids if i not in unit["sessions"]]
path.write_text(header + yaml.dump(course, sort_keys=False, allow_unicode=True, width=110))
print(", ".join(f"{u['title']} ({len(u['sessions'])})" for u in course["units"]))
