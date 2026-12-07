#!/usr/bin/env bash
# Build a release-signed Android APK and publish it as the latest download on the server.
#   scripts/publish-android.sh            # bump build number, build, verify signature, upload
# Needs: Flutter, mobile/android/key.properties (release keystore), SSH access to the server.
# The page https://chat.zenitzu.com/download always offers the newest published build.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${DEPLOY_HOST:-ubuntu@13.201.110.182}"
KEY="${DEPLOY_KEY:-$ROOT/whitecastle-key.pem}"
API="${APP_API:-https://chat.zenitzu.com}"
REMOTE_DIR="${RELEASES_DIR:-/home/ubuntu/baatchit-data/releases}"
KEEP=5
SSH=(ssh -i "$KEY" -o BatchMode=yes "$HOST")
cd "$ROOT/mobile"

PROPS=android/key.properties
[ -f "$PROPS" ] || { echo "missing $PROPS (release keystore); refusing to build"; exit 1; }
prop() { grep "^$1=" "$PROPS" | cut -d= -f2-; }

# Version: name from pubspec, build number = 1 + max(local, published) so phones accept it as an update.
line=$(grep -E '^version: ' pubspec.yaml); ver=${line#version: }; name=${ver%%+*}; local_build=${ver##*+}
remote_build=$("${SSH[@]}" "cat $REMOTE_DIR/latest.json 2>/dev/null" | sed -n 's/.*"build": *\([0-9]*\).*/\1/p' || true)
build=$(( (local_build > ${remote_build:-0} ? local_build : ${remote_build:-0}) + 1 ))
sed -i.bak "s/^version: .*/version: $name+$build/" pubspec.yaml && rm pubspec.yaml.bak
echo "building $name+$build against $API"

flutter build apk --release --dart-define=API="$API" --build-name="$name" --build-number="$build"
APK=build/app/outputs/flutter-apk/app-release.apk

# Refuse to publish anything not signed with the release key (e.g. the debug key).
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
APKSIGNER=$(ls -d "$SDK"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1)
[ -x "$APKSIGNER" ] || { echo "apksigner not found under $SDK/build-tools"; exit 1; }
want=$(keytool -list -v -keystore "$(prop storeFile)" -storepass "$(prop storePassword)" -alias "$(prop keyAlias)" | sed -n 's/.*SHA256: //p' | tr -d ':' | tr 'A-F' 'a-f')
got=$("$APKSIGNER" verify --print-certs "$APK" | sed -n 's/.*certificate SHA-256 digest: //p' | head -1)
[ -n "$want" ] && [ "$want" = "$got" ] || { echo "APK is NOT signed with the release key (got $got); not publishing"; exit 1; }
echo "signature ok: release key $got"

FILE="baatchit-$name-$build.apk"
SHA=$(shasum -a 256 "$APK" | cut -d' ' -f1); SIZE=$(stat -f%z "$APK" 2>/dev/null || stat -c%s "$APK")
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
"${SSH[@]}" "mkdir -p $REMOTE_DIR"
scp -i "$KEY" -q "$APK" "$HOST:$REMOTE_DIR/$FILE.part"
# Swap in atomically: the APK first, then latest.json, then prune old builds.
"${SSH[@]}" "set -e; cd $REMOTE_DIR; echo '$SHA  $FILE.part' | sha256sum -c --quiet; mv $FILE.part $FILE
printf '{\n  \"version\": \"%s\",\n  \"build\": %s,\n  \"file\": \"%s\",\n  \"size\": %s,\n  \"sha256\": \"%s\",\n  \"publishedAt\": \"%s\"\n}\n' '$name' $build '$FILE' $SIZE '$SHA' '$NOW' > latest.json.tmp && mv latest.json.tmp latest.json
ls -1t baatchit-*.apk | tail -n +$((KEEP + 1)) | xargs -r rm -f"
echo "published $FILE ($SIZE bytes) -> $API/download"
