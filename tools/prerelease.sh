#!/bin/bash
# bash tools/prerelease.sh <previous release folder> : every check a release must pass. Prints one line per check; exits 1 if any failed.
cd "$(dirname "$0")/.."; L=$(mktemp -d); OK=1; say() { echo "$(date -u +%H:%M:%S) $*"; }
judge() { # name, log, pattern that must be there, pattern that must not
  if grep -qE "$3" "$L/$2" && ! grep -qE "${4:-FAIL|STUCK|DIFFERENT|ERR }" "$L/$2"; then say "ok    $1"; else OK=0; say "FAIL  $1 ($L/$2)"; tail -6 "$L/$2" | cut -c1-300; fi; }
# 1. what does not depend on anything else
npx tsc -p . > $L/tsc 2>&1 && echo clean >> $L/tsc & npx vitest run --root . > $L/tests 2>&1 & node build.mjs full > $L/build 2>&1 & wait
judge "types" tsc clean "error"; judge "tests" tests "Tests .* passed" "failed"; judge "build" build "built dist 2026-12-26T01:00:00.000Z" "rror"; grep -q loadRun dist/game/assets/*.js && { OK=0; say "FAIL  dev handles in the bundle"; }; grep -qE "static ?\{" dist/game/assets/*.js && { OK=0; say "FAIL  older iPhones can't read the bundle"; }
# 2. bots on one side, the release and its saves on the other
(for d in 0 1 2; do npx tsx tests/sim.ts 60 $d > $L/sim$d 2>&1; done) & BOTS=$!
# the clock a day and a half back for both, and then the real one
(cd dist && SHIFT=-129600000 HOST=127.0.0.1 PORT=3790 DATA_DIR=$(mktemp -d) exec node --import ../tools/rehearse/shift.mjs server.js >/dev/null) & P=$!; (cd dist && HOST=127.0.0.1 PORT=3791 DATA_DIR=$(mktemp -d) exec node server.js >/dev/null) & P2=$!; sleep 1.5; SHIFT=-129600000 node --import ./tools/rehearse/shift.mjs dist/check-lock.mjs http://127.0.0.1:3790 > $L/lock 2>&1; node dist/check-lock.mjs http://127.0.0.1:3791 > $L/lock2 2>&1; kill $P $P2; judge "the lock follows the real clock" lock2 "OK: (locked|open)" "FAIL"
judge "locked before the hour" lock "OK: locked" "FAIL"
[ -n "$1" ] && { node tools/rehearse/update.mjs "$1" dist > $L/update 2>&1; judge "update in the middle of a fight" update "update: OK" "FAIL"; }
npx tsx tools/rehearse/saves.ts $L/rooms > $L/saves 2>&1; cp -r $L/rooms $L/rooms2
(cd tools/rehearse; [ -n "$1" ] && node rollback.mjs $L/rooms "$1" 3783 > $L/rollback 2>&1 & node rollback.mjs $L/rooms2 "$PWD/../../dist" 3784 > $L/rooms.log 2>&1 & wait)
judge "$(head -1 $L/saves), and this release goes on with all of them" rooms.log "rollback: OK"; [ -n "$1" ] && judge "the release before it goes on with them too" rollback "rollback: OK"
(cd tools/rehearse; node solo.mjs $L/rooms "$PWD/../../dist" 3786 look > $L/solo 2>&1 & [ -n "$1" ] && node solo.mjs $L/rooms "$1" 3785 > $L/solo-old 2>&1; wait)
judge "$(tail -1 $L/solo), in a browser" solo "solo: OK" "FAIL"; [ -n "$1" ] && judge "the release before it opens the solo games too" solo-old "solo: OK" "FAIL"
rm -rf dist-auto; cp -r dist dist-auto; NODE_ENV=development npx vite build --mode development --outDir ../../dist-auto/game --emptyOutDir > $L/dev 2>&1; wait $BOTS
for d in 0 1 2; do judge "60 bot runs, difficulty $d: $(head -1 $L/sim$d | grep -o 'wins [0-9]*')" sim$d "wins [1-9]" "TypeError|never|too long"; done
# 3. the two long rehearsals
timeout 170 node tools/rehearse/gate.mjs "$PWD/dist" > $L/gate 2>&1 & G=$!; timeout 200 node tools/rehearse/phones.mjs 75 "$PWD/dist-auto" > $L/phones 2>&1 & PH=$!; (cd dist && SHIFT=129600000 HOST=127.0.0.1 PORT=3788 DATA_DIR=$(mktemp -d) exec node --import ../tools/rehearse/shift.mjs server.js > /dev/null) & S=$!; sleep 1.5; node tools/rehearse/idle.mjs http://127.0.0.1:3788 1.5 > $L/idle 2>&1; kill $S; wait $G $PH
judge "opening: countdown, start, restarts" gate "message arrives: true" "ERR |false|TypeError|FAILED"; judge "two phones: lock, restart and kill in a fight" phones "both screens agree"; judge "a phone that does nothing, and one that misses its signals" idle "^OK" "FAIL"
say "logs in $L"; [ $OK = 1 ] && say "ALL CHECKS PASSED" || { say "NOT READY"; exit 1; }
