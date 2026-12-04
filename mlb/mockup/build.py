# Embeds data.json and assets.json (both from snap.py) into template.html -> mockup.html.
# Usage: python3 -I build.py
import json, pathlib
here = pathlib.Path(__file__).parent
def embed(name, default):
    p = here / name
    return json.dumps(json.load(open(p)) if p.exists() else default, separators=(",", ":")).replace("</", "<\\/")
html = (here / "template.html").read_text()
html = html.replace("__DATA__", embed("data.json", None)).replace("__ASSETS__", embed("assets.json", {"logos": {}, "heads": {}}))
(here / "mockup.html").write_text(html)
print("wrote", here / "mockup.html", round(len(html) / 1024), "KB")
