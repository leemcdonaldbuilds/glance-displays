#!/bin/sh
# Retakes every picture in docs/img from the demo desks in ui/src/demo.ts.
# No real screen is ever captured: the pictures come from the interface running in a browser
# on made-up data. Run from Git Bash on Windows with the dev server up (npm run dev in ui/).
#
#   sh docs/take-screenshots.sh            all of them
#   sh docs/take-screenshots.sh hero-dark  just the ones named

set -e
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/img"
tmp="${TMPDIR:-/tmp}/glance-shots"
edge="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
base="http://localhost:5273"
mkdir -p "$out" "$tmp"

want() { [ -z "$only" ] || echo " $only " | grep -q " $1 "; }
only="$*"

# shot <name> <width,height> <address>
shot() {
  want "$1" || return 0
  "$edge" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --user-data-dir="$(cygpath -w "$tmp/profile")" --window-size="$2" --virtual-time-budget=6000 \
    --screenshot="$(cygpath -w "$out/$1.png")" "$3" >/dev/null 2>&1
  echo "$1.png $(wc -c < "$out/$1.png") bytes"
}
# The main window is 1240 x 780, plus 32 for the pretend title bar.
win="1240,812"
app() { shot "$1" "${3:-$win}" "$base/?still=1&theme=${4:-dark}&$2"; }

# The main window
app hero-dark        "demo=home"
app hero-light       "demo=home" "$win" light
app scene-settings   "demo=tv&select=tv"
app cables           "demo=wfh&view=wiring"
app cables-preview   "demo=home&scene=couch&view=peek"
app pictures         "demo=home&view=art" "1040,760"
app monitor          "demo=home&page=main" "1240,950"
app warnings         "demo=wfh&away=right"
app settings         "demo=home&view=settings" "1240,870"

# The small windows, over a drawn desktop
app tray-menu        "demo=home&popup=menu&tv=off" "560,640"
app suggestion       "demo=home&popup=pill" "620,220"
app keep             "demo=home&popup=confirm" "1280,720"
want identify && shot identify "1280,720" "$base/?theme=dark&demo=home&popup=identify&n=2&name=Side%20monitor&tint=%236ccb5f" # mid-flash, so no still=1

# Use cases
app use-wfh          "demo=wfh"
app use-tv           "demo=tv"
app use-stream       "demo=stream"
app use-dock         "demo=dock&scene=open"

# The phone page is served by the app itself (ui/src-tauri/src/remote.html). Here it is opened
# from a file with a made-up answer in place of the PC.
if want phone; then
  node - "$here/../ui/src-tauri/src/remote.html" "$tmp/phone.html" <<'EOF'
const fs = require('fs');
const [page, to] = process.argv.slice(2);
const state = {
  scenes: [['Everyday', true], ['Focus'], ['Couch'], ['Film night'], ['All three']].map(([name, active], i) => ({ id: String(i), name, active: !!active })),
  displays: [
    { id: 'main', name: 'Main monitor', tint: '#4cc2ff', presence: 'here', input: '0F', inputs: [{ code: '0F', label: 'DisplayPort', machine: 'This PC' }, { code: '11', label: 'HDMI', machine: 'Work laptop' }, { code: '12', label: 'HDMI 2', machine: 'Console' }] },
    { id: 'side', name: 'Side monitor', tint: '#6ccb5f', presence: 'here', input: '0F', inputs: [{ code: '0F', label: 'DisplayPort', machine: 'This PC' }, { code: '1B', label: 'USB-C', machine: 'Work laptop' }] },
    { id: 'tv', name: 'Living room TV', tint: '#f7894a', presence: 'off' },
  ],
};
const fake = `<script>window.fetch = async () => ({ ok: true, status: 200, json: async () => (${JSON.stringify(state)}) });</script>`;
fs.writeFileSync(to, fs.readFileSync(page, 'utf8').replace('<script>', fake + '<script>'));
EOF
  shot phone "500,900" "file:///$(cygpath -m "$tmp/phone.html")"
fi
