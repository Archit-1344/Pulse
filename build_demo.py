"""Build an offline replay from the same compiled dashboard and audited plans."""

import json, re
from app.demo import replay, ROOT

dist = ROOT / "frontend/dist"
html = (dist / "index.html").read_text(encoding="utf8")
case = json.dumps(replay(), ensure_ascii=False).replace("<", r"\u003c")


def inline(path):
    return (dist / path).read_text(encoding="utf8")


html = re.sub(
    r'<link rel="stylesheet"[^>]+href="([^"]+)">',
    lambda m: "<style>" + inline(m[1]) + "</style>",
    html,
)
html = re.sub(
    r'<script type="module"[^>]+src="([^"]+)"></script>',
    lambda m: (
        "<script>window.REPLAY="
        + case
        + ';</script><script type="module">'
        + inline(m[1]).replace("</script", r"<\/script")
        + "</script>"
    ),
    html,
)
html += (
    "\n<!--\n"
    + (ROOT / "THIRD_PARTY.txt").read_text(encoding="utf8").replace("--", "- -")
    + "\n-->\n"
)
(ROOT / "Festival-Replay.html").write_text(html, encoding="utf8")
