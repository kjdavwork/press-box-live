# Embeds data.json and logos.json (both from snap.py) into template.html -> mockup.html.  Usage (from soccer/): python3 -I mockup/build.py
import json, pathlib
here = pathlib.Path(__file__).parent
data = json.dumps(json.load(open(here / "data.json")), separators=(",", ":")).replace("</", "<\\/")
logos = json.load(open(here / "logos.json")) if (here / "logos.json").exists() else {}
css = "".join(f".lg-{i}{{--lgl:url(data:image/png;base64,{v['light']})" + (f";--lgd:url(data:image/png;base64,{v['dark']})" if v.get("dark") else "") + "}" for i, v in logos.items())
html = (here / "template.html").read_text().replace("__DATA__", data).replace("__LOGOS__", css).replace("__LOGO_IDS__", json.dumps(sorted(logos)))
(here / "mockup.html").write_text(html)
print("wrote", here / "mockup.html", len(html), "bytes")
