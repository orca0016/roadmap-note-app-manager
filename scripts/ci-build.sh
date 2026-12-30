#!/usr/bin/env bash
set -o pipefail
log=$(mktemp)
trap 'rm -f "$log"' EXIT
if "$@" 2>&1 | tee "$log"; then
  exit 0
else
  status=$?
fi
python3 - "$log" <<'PY'
import pathlib, sys
text = pathlib.Path(sys.argv[1]).read_text(errors="replace")
lines = text.splitlines()
detail = "\n".join(lines[-65:])[-7000:]
detail = detail.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
print("::error title=Build failed::" + detail)
PY
exit "$status"
