#!/usr/bin/env bash
# save-timing.sh <run folder> <tokens> <tool uses> <ms>: numbers from the notification of a finished run
set -eu
mkdir -p "$1"
node -e 'const [d,t,u,m]=process.argv.slice(1);require("fs").writeFileSync(d+"/timing.json",JSON.stringify({total_tokens:+t,tool_uses:+u,duration_ms:+m,total_duration_seconds:Math.round(m/100)/10},null,2))' "$@"
cat "$1/timing.json"
