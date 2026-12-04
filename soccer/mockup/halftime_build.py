# Embeds the crests (logos.json, from snap.py) into halftime_template.html -> halftime_mockup.html.  Usage (from soccer/): python3 -I mockup/halftime_build.py
import json, pathlib
here = pathlib.Path(__file__).parent
ids = ["359", "364", "382", "367", "86", "83", "132", "160", "20232", "18966", "227"]
logos = json.load(open(here / "logos.json"))
crests = {i: "data:image/png;base64," + logos[i]["light"] for i in ids if i in logos}
html = (here / "halftime_template.html").read_text().replace("__CRESTS__", json.dumps(crests))
(here / "halftime_mockup.html").write_text(html)
print("wrote", here / "halftime_mockup.html", len(html), "bytes")
