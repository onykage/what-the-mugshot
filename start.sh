#!/usr/bin/env bash
# Launch What the Mugshot on this machine and the local network.
#
#   ./start.sh            serve on port 8080
#   ./start.sh 9000       serve on another port
#   ./start.sh --open     also open it in the default browser
#
# Stop with Ctrl+C.

set -euo pipefail

cd "$(dirname "$0")"

port=8080
open_browser=false
for arg in "$@"; do
  case "$arg" in
    --open) open_browser=true ;;
    -h|--help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    ''|*[!0-9]*) echo "Unknown option: $arg (try --help)" >&2; exit 1 ;;
    *) port="$arg" ;;
  esac
done

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required but wasn't found." >&2
  exit 1
fi

if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then
  echo "Port $port is already in use. Pick another: ./start.sh 9000" >&2
  exit 1
fi

lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}')"

echo "What the Mugshot is running."
echo "  This computer:  http://localhost:$port"
[ -n "$lan_ip" ] && echo "  Phones/TVs:     http://$lan_ip:$port"
echo "Press Ctrl+C to stop."

if $open_browser && command -v xdg-open >/dev/null 2>&1; then
  (sleep 1 && xdg-open "http://localhost:$port" >/dev/null 2>&1) &
fi

# Plain static server with caching off, so a refresh always picks up edits.
exec python3 - "$port" <<'PY'
import http.server, sys

class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass

try:
    http.server.ThreadingHTTPServer(("0.0.0.0", int(sys.argv[1])), NoCache).serve_forever()
except KeyboardInterrupt:
    print("\nStopped.")
PY
