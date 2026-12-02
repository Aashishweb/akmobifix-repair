#!/usr/bin/env bash
# GitHub Pages has no app routing. Make app pages survive a refresh or a shared link:
#  - site/404.html sends /<app>/<page> to /<app>/?__route=/<app>/<page>
#  - each app's index.html puts /<app>/<page> back in the address bar before the app starts.
# Usage: scripts/pages-routing.sh <site-dir>   (the folder that holds customer/, staff/, admin/)
set -euo pipefail
site="$1"
here="$(cd "$(dirname "$0")/.." && pwd)"
cp "$here/web/404.html" "$site/404.html"
restore='<script>(function(){try{var q=new URLSearchParams(location.search),r=q.get("__route"),b=location.pathname.replace(/\/?$/,"/");if(r&&r.indexOf(b)===0&&r.indexOf("//")<0){history.replaceState(null,"",r+location.hash);}}catch(e){}})();</script>'
for app in customer staff admin; do
  f="$site/$app/index.html"
  [ -f "$f" ] || continue
  grep -q '__route' "$f" && continue
  # Right after <head>, so it runs before the app's (deferred) scripts.
  python3 - "$f" "$restore" <<'PY'
import sys
p, snippet = sys.argv[1], sys.argv[2]
s = open(p, encoding='utf-8').read()
i = s.index('<head>') + len('<head>')
open(p, 'w', encoding='utf-8').write(s[:i] + '\n    ' + snippet + s[i:])
PY
  # The old per-app copies never worked on GitHub Pages (only the site's root 404.html is used).
  rm -f "$site/$app/404.html"
done
