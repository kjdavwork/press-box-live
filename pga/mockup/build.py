# Embeds data.json (snap.py) and assets.json (fetch_assets.py) into template.html -> mockup.html.
# Usage: python3 -I build.py
import json, pathlib
here = pathlib.Path(__file__).parent
def embed(name, default):
    p = here / name
    return json.dumps(json.load(open(p)) if p.exists() else default, separators=(",", ":")).replace("</", "<\\/")
html = (here / "template.html").read_text()
html = html.replace("__DATA__", embed("data.json", None)).replace("__ASSETS__", embed("assets.json", {"heads": {}, "flags": {}}))
(here / "mockup.html").write_text(html)
print("wrote", here / "mockup.html", len(html), "bytes")
