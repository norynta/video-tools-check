#!/bin/bash
# bash build.sh <app...> : for each app makes the iPhone project, builds it for the simulator and for real iPhones (unsigned), opens it and takes a picture.
set -euo pipefail; mkdir -p out; H=$(ls -d "$PWD"/node_modules/hermes-compiler/hermesc/osx-bin/hermesc); bad=0
if [ -z "${SIM:-}" ]; then
SIM=$(xcrun simctl list devices available -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devices,k=Object.keys(d).filter(k=>/iOS/.test(k)&&d[k].some(p=>/^iPhone/.test(p.name))).sort((a,b)=>a.localeCompare(b,"en",{numeric:true})).at(-1);console.log(d[k].find(p=>/^iPhone/.test(p.name)).udid)'); xcrun simctl boot "$SIM"; xcrun simctl bootstatus "$SIM" -b >/dev/null; export SIM
# Each app runs as its own process, so one failure stops only that app.
for a in "$@"; do bash "$0" "$a" || { echo "FAIL $a"; bad=1; }; done; exit $bad
fi
ID=$SIM
one() { local a=$1 id cfg name; rm -rf ios assets app.json index.js; cp -R "apps/$a/assets" assets; cp "apps/$a/app.json" app.json; echo 'export default null;' > index.js
  id=$(node -p 'require("./app.json").expo.ios.bundleIdentifier'); npx expo prebuild --platform ios --no-install; (cd ios && pod install); name=$(basename ios/*.xcworkspace .xcworkspace)
  "$H" -O -emit-binary -out "$a.hbc" "apps/$a/main.jsbundle" 2>/dev/null
  for cfg in iphonesimulator iphoneos; do SKIP_BUNDLING=1 xcodebuild -workspace "ios/$name.xcworkspace" -scheme "$name" -configuration Release -sdk $cfg -destination "generic/platform=$([ $cfg = iphoneos ] && echo iOS || echo 'iOS Simulator')" -derivedDataPath dd CODE_SIGNING_ALLOWED=NO -quiet; cp "$a.hbc" "dd/Build/Products/Release-$cfg/$name.app/main.jsbundle"; done
  mkdir -p "out/$a/Payload"; cp -R "dd/Build/Products/Release-iphoneos/$name.app" "out/$a/Payload/"; (cd "out/$a" && zip -qry unsigned.ipa Payload && rm -r Payload)
  xcrun simctl install "$ID" "dd/Build/Products/Release-iphonesimulator/$name.app"; xcrun simctl launch "$ID" "$id"; sleep 12; xcrun simctl io "$ID" screenshot "out/$a/screen.png"; xcrun simctl spawn "$ID" launchctl list | grep "$id" >/dev/null || { echo "$a closed by itself"; exit 1; }; xcrun simctl terminate "$ID" "$id"; echo "ok $a"; }
one "$1"
