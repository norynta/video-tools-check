#!/bin/bash
# bash build.sh <slug...>  On a Mac with xcodegen: buys and refunds in Apple's test store, takes a picture, and builds for real iPhones, unsigned. Results go to out/<slug>/.
set -uo pipefail; cd "$(dirname "$0")"; root=$PWD; mkdir -p out; bad=0; export BUILD=${BUILD:-1}
SIM=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices,k=Object.keys(d).filter(k=>/iOS/.test(k)&&d[k].some(p=>/^iPhone/.test(p.name))).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).at(-1),l=d[k].filter(p=>/^iPhone/.test(p.name));console.log((l.find(p=>/Pro Max/.test(p.name))??l[0]).udid)'); xcrun simctl boot "$SIM" || true; xcrun simctl bootstatus "$SIM" -b >/dev/null
one() { local s=$1 o=$root/out/$1 dd=$root/dd; mkdir -p "$o"; cd "$root/games/$s"; xcodegen generate --quiet || return 1
  [ -n "${NOTEST:-}" ] || xcodebuild test -project Game.xcodeproj -scheme Game -destination "id=$SIM" -derivedDataPath "$dd" CODE_SIGNING_ALLOWED=YES CODE_SIGN_IDENTITY=- > "$o/test.log" 2>&1 || { grep -E "error|XCT|failed" "$o/test.log" | head -20; echo "FAIL $s: test"; return 1; }
  if [ -z "${NOTEST:-}" ]; then xcrun simctl launch "$SIM" "com.norynta.$s" >/dev/null; sleep 6; xcrun simctl io "$SIM" screenshot "$o/screen.png" 2>/dev/null; xcrun simctl terminate "$SIM" "com.norynta.$s"; fi
  xcodebuild build -project Game.xcodeproj -scheme Game -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath "$dd" -quiet || return 1
  # iPhone only: with iPad in this list Apple refuses the upload (90474), hours later and without a message.
  [ "$(plutil -extract UIDeviceFamily json -o - "$dd/Build/Products/Release-iphoneos/Game.app/Info.plist")" = "[1]" ] || { echo "FAIL $s: not iPhone only"; return 1; }
  rm -rf "$o/Payload"; mkdir "$o/Payload"; cp -R "$dd/Build/Products/Release-iphoneos/Game.app" "$o/Payload/"; (cd "$o" && zip -qry unsigned.ipa Payload && rm -r Payload); echo "ok   $s"; }
for s in "$@"; do (one "$s") || { echo "FAIL $s"; bad=1; }; done; exit $bad
