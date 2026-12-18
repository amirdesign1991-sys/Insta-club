#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
OUT_DIR="$ROOT_DIR/release-bazaar"
KEY_DIR="$HOME/instaclub-keys"
KEYSTORE_PATH="$KEY_DIR/bazaar-release.keystore"
PASS_FILE="$KEY_DIR/keystore.pass"
KEY_ALIAS="instaclub"
SDK_DIR="/opt/android-sdk"
APP_VERSION_CODE="${1:-1}"
APP_VERSION_NAME="${2:-1.0.0}"

echo "=== [1/6] Checking Java 21 & build tools ==="
if ! java -version 2>&1 | grep -q 'version "21' || \
   ! command -v keytool >/dev/null 2>&1 || \
   ! command -v unzip >/dev/null 2>&1 || \
   ! command -v wget >/dev/null 2>&1 || \
   ! command -v openssl >/dev/null 2>&1; then
  apt-get update -y
  DEBIAN_FRONTEND=noninteractive apt-get install -y openjdk-21-jdk unzip wget openssl
fi

JAVA21_BIN="$(update-alternatives --list javac 2>/dev/null | grep 'java-21' | head -n 1 || command -v javac)"
JAVA_HOME_DETECTED="$(dirname "$(dirname "$(readlink -f "$JAVA21_BIN")")")"
export JAVA_HOME="$JAVA_HOME_DETECTED"
export PATH="$JAVA_HOME/bin:$PATH"

echo "=== [2/6] Installing Android SDK 35 Command-Line Tools (if needed) ==="
if [ ! -d "$SDK_DIR/cmdline-tools/latest" ]; then
  mkdir -p "$SDK_DIR/cmdline-tools"
  TMP_ZIP="/tmp/android-cmdtools.zip"
  wget -q --show-progress -O "$TMP_ZIP" \
    "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
  TMP_EXTRACT="/tmp/android-cmdtools-extract"
  rm -rf "$TMP_EXTRACT"
  mkdir -p "$TMP_EXTRACT"
  unzip -q "$TMP_ZIP" -d "$TMP_EXTRACT"
  mv "$TMP_EXTRACT/cmdline-tools" "$SDK_DIR/cmdline-tools/latest"
  rm -rf "$TMP_ZIP" "$TMP_EXTRACT"
fi

export ANDROID_SDK_ROOT="$SDK_DIR"
export ANDROID_HOME="$SDK_DIR"
export PATH="$SDK_DIR/cmdline-tools/latest/bin:$SDK_DIR/platform-tools:$PATH"

yes | "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true
"$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK_DIR" \
  "platform-tools" "platforms;android-35" "build-tools;35.0.0"

echo "=== [3/6] Preparing persistent Cafe Bazaar release keystore ==="
mkdir -p "$KEY_DIR"
chmod 700 "$KEY_DIR"
if [ ! -f "$PASS_FILE" ]; then
  openssl rand -hex 16 > "$PASS_FILE"
  chmod 600 "$PASS_FILE"
fi
KEY_PASS="$(cat "$PASS_FILE")"

if [ ! -f "$KEYSTORE_PATH" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=InstaClub, OU=Mobile, O=DokanoApp, L=Tehran, S=Tehran, C=IR"
fi

SHA256_FP="$(keytool -list -v -keystore "$KEYSTORE_PATH" -alias "$KEY_ALIAS" -storepass "$KEY_PASS" | awk '/SHA256:/ {print $2; exit}')"
echo "Release Keystore SHA-256: $SHA256_FP"

echo "=== [4/6] Bundling React/Vite app inside standalone Android APK ==="
cd "$ROOT_DIR"
echo "Current git commit: $(git log -1 --oneline 2>/dev/null || echo unknown)"
if [ ! -f "$ROOT_DIR/src/components/VideoStudio.tsx" ]; then
  echo "ERROR: src/components/VideoStudio.tsx not found!"
  echo "Make sure latest changes from AI Studio are pushed to GitHub and pulled on this server."
  exit 1
fi
npm install --legacy-peer-deps
rm -rf "$ROOT_DIR/dist" "$ANDROID_DIR/app/src/main/assets/public"
CAPACITOR_BUILD=1 npm run build
npx cap sync android

echo "=== [5/6] Compiling signed native Android APK & AAB (API 35) ==="
export BAZAAR_KEYSTORE_PATH="$KEYSTORE_PATH"
export BAZAAR_KEYSTORE_PASSWORD="$KEY_PASS"
export BAZAAR_KEY_ALIAS="$KEY_ALIAS"
export BAZAAR_KEY_PASSWORD="$KEY_PASS"
export BAZAAR_VERSION_CODE="$APP_VERSION_CODE"
export BAZAAR_VERSION_NAME="$APP_VERSION_NAME"

GRADLE_EXTRA_ARGS=()
ARCH="$(uname -m)"
if [ "$ARCH" = "aarch64" ] || [ "$ARCH" = "arm64" ]; then
  echo "Detected ARM64 host ($ARCH). Checking native aapt2 override..."
  if ! command -v aapt2 >/dev/null 2>&1; then
    apt-get update -y && DEBIAN_FRONTEND=noninteractive apt-get install -y aapt2 || true
  fi
  if command -v aapt2 >/dev/null 2>&1; then
    AAPT2_BIN="$(command -v aapt2)"
    echo "Using native ARM64 aapt2: $AAPT2_BIN"
    GRADLE_EXTRA_ARGS+=("-Pandroid.aapt2FromMavenOverride=$AAPT2_BIN")
  else
    echo "ERROR: Official Google aapt2 binary is x86_64-only and cannot run on ARM64 ($ARCH)."
    echo "Run the GitHub Actions workflow 'Build Cafe Bazaar Native Android App (APK & AAB)' instead."
    exit 1
  fi
fi

cd "$ANDROID_DIR"
chmod +x ./gradlew
./gradlew --no-daemon "${GRADLE_EXTRA_ARGS[@]}" assembleRelease bundleRelease

echo "=== [6/6] Exporting & verifying Cafe Bazaar APK & AAB ==="
mkdir -p "$OUT_DIR"
cp "$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk" "$OUT_DIR/instaclub-bazaar.apk"
cp "$ANDROID_DIR/app/build/outputs/bundle/release/app-release.aab" "$OUT_DIR/instaclub-bazaar.aab"

# Rebuild web dist with PWA support for the live site
cd "$ROOT_DIR"
npm run build

APKSIGNER_BIN="$SDK_DIR/build-tools/35.0.0/apksigner"
if [ -x "$APKSIGNER_BIN" ]; then
  "$APKSIGNER_BIN" verify --print-certs "$OUT_DIR/instaclub-bazaar.apk"
fi
ls -lh "$OUT_DIR/instaclub-bazaar.apk" "$OUT_DIR/instaclub-bazaar.aab"

echo ""
echo "=========================================================="
echo "Native Standalone Android Build Complete! (v${APP_VERSION_NAME} / code ${APP_VERSION_CODE})"
echo "  APK (Install on Phone & Bazaar): $OUT_DIR/instaclub-bazaar.apk"
echo "  AAB (Cafe Bazaar Bundle):        $OUT_DIR/instaclub-bazaar.aab"
echo "  Direct Phone Download URL:       https://insta.dokanoapp.ir/downloads/instaclub-bazaar.apk?v=${APP_VERSION_NAME}"
echo "  Keystore Backup (KEEP SAFE!):    $KEYSTORE_PATH"
echo "  SHA-256 Fingerprint:             $SHA256_FP"
echo "=========================================================="
