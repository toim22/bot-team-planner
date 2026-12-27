#!/bin/sh
# Runs every script test, the slow file in four parts at the same time. Usage: sh run-all.sh
cd "$(dirname "$0")" || exit 1
out=$(mktemp -d)
for i in 1 2 3 4; do (SHARD=$i/4 node --test --test-reporter=spec vault.test.mjs > "$out/vault-$i" 2>&1; echo $? > "$out/vault-$i.code") & done
for f in setup missed; do (node --test --test-reporter=spec $f.test.mjs > "$out/$f" 2>&1; echo $? > "$out/$f.code") & done
wait
code=0
for f in vault-1 vault-2 vault-3 vault-4 setup missed; do
  [ "$(cat "$out/$f.code")" = 0 ] || { code=1; echo "FAILED: $f"; grep -v "✔" "$out/$f"; }
  echo "$f: $(grep -E '^ℹ (pass|fail) ' "$out/$f" | tr '\n' ' ')"
done
rm -rf "$out"
exit $code
