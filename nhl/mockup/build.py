# Embeds data.json and logos.json (both from snap.py) into template.html -> mockup.html.  Usage (from nhl/): python3 -I mockup/build.py
import json, pathlib
here = pathlib.Path(__file__).parent
data = json.dumps(json.load(open(here / "data.json")), separators=(",", ":")).replace("</", "<\\/")
logos = json.load(open(here / "logos.json")) if (here / "logos.json").exists() else {}
u = lambda b: f"url(data:image/svg+xml;base64,{b})"
css = "".join(f".lg-{a}{{--lgl:{u(v['light'])}" + (f";--lgd:{u(v['dark'])}" if v.get("dark") else "") + "}" for a, v in logos.items())
html = (here / "template.html").read_text().replace("__DATA__", data).replace("__LOGOS__", css).replace("__LOGO_IDS__", json.dumps(sorted(logos)))
(here / "mockup.html").write_text(html)
print("wrote", here / "mockup.html", len(html), "bytes")
