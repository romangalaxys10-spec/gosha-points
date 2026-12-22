#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/data/user/0/ai.antigem/files/home/projects/gosha-points"
ANDROID_DIR="$PROJECT_DIR/android"
WEB_DIR="$PROJECT_DIR/web"
BUILD_DIR="$ANDROID_DIR/build"
DIST_DIR="$PROJECT_DIR/dist"

SDK_DIR="/data/user/0/ai.antigem/files/home/android-sdk"
ANDROID_JAR="$SDK_DIR/platforms/android-37.0/android.jar"
D8_JAR="$SDK_DIR/build-tools/36.0.0/lib/d8.jar"
KEYSTORE="$HOME/.android/debug.keystore"

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"/{compiled,gen,classes,dex,assets/web} "$DIST_DIR"

# Copy web app into APK assets
cp -r "$WEB_DIR/"* "$BUILD_DIR/assets/web/"

# 1. Compile Android resources
aapt2 compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/compiled/res.zip"

# 2. Link resources + manifest + assets -> unsigned base APK + R.java
aapt2 link \
  -o "$BUILD_DIR/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  -A "$BUILD_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  --auto-add-overlay \
  "$BUILD_DIR/compiled/res.zip"

# 3. Compile Java sources
javac \
  -source 11 -target 11 \
  -cp "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/gosha/points/R.java" \
  "$ANDROID_DIR/src/com/gosha/points/MainActivity.java" \
  "$ANDROID_DIR/src/com/gosha/points/PipControlService.java"

# 4. Dex with d8
find "$BUILD_DIR/classes" -name "*.class" > "$BUILD_DIR/class_list.txt"
java -cp "$D8_JAR" com.android.tools.r8.D8 \
  --lib "$ANDROID_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  $(cat "$BUILD_DIR/class_list.txt")

# 5. Add classes.dex to base APK
(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/base.apk" classes.dex)

# 6. Align APK
zipalign -f -p 4 "$BUILD_DIR/base.apk" "$BUILD_DIR/aligned.apk"

# 7. Sign APK with debug keystore (creates one if missing)
if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -v -keystore "$KEYSTORE" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
fi

OUT_APK="$DIST_DIR/GoshaPoints.apk"
apksigner sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --ks-key-alias androiddebugkey \
  --key-pass pass:android \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

# 8. Verify APK signature
apksigner verify --verbose "$OUT_APK"
ls -lh "$OUT_APK"
echo "APK built successfully: $OUT_APK"
