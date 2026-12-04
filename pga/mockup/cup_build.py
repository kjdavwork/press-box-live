# Embeds cup_data.json and cup_assets.json (both from cup_snap.py) into cup_template.html -> cup_mockup.html.
# Usage: python3 -I cup_build.py
import json, pathlib
here = pathlib.Path(__file__).parent
def embed(name, default):
    p = here / name
    return json.dumps(json.load(open(p)) if p.exists() else default, separators=(",", ":")).replace("</", "<\\/")
html = (here / "cup_template.html").read_text()
html = html.replace("__DATA__", embed("cup_data.json", None)).replace("__ASSETS__", embed("cup_assets.json", {"heads": {}, "flags": {}, "logos": {}}))
(here / "cup_mockup.html").write_text(html)
print("wrote", here / "cup_mockup.html", len(html), "bytes")
