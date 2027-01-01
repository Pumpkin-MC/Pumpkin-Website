#!/bin/sh
# Pumpkin Installer
# Usage: curl -sSfL https://pumpkinmc.org/install.sh | sh
set -e

REPO="${PUMPKIN_REPO:-Pumpkin-MC/Pumpkin}"
TAG="${PUMPKIN_TAG:-latest}"
INSTALL_DIR="${PUMPKIN_INSTALL_DIR:-./pumpkin-server}"

# ANSI colours (disabled if not a terminal or NO_COLOR is set)
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  BOLD="\033[1m"
  ORANGE="\033[38;5;208m"
  GREEN="\033[32m"
  RED="\033[31m"
  RESET="\033[0m"
else
  BOLD="" ORANGE="" GREEN="" RED="" RESET=""
fi

info()    { printf "${ORANGE}${BOLD}[pumpkin]${RESET} %s\n" "$*"; }
success() { printf "${GREEN}${BOLD}[pumpkin]${RESET} %s\n" "$*"; }
error()   { printf "${RED}${BOLD}[pumpkin] error:${RESET} %s\n" "$*" >&2; exit 1; }

# ── OS / arch detection ───────────────────────────────────────────────────────

detect_os() {
  if [ "$(uname -o 2>/dev/null)" = "Android" ] || [ -n "${ANDROID_ROOT:-}" ] || (command -v getprop >/dev/null 2>&1 && [ -n "$(getprop ro.build.version.release 2>/dev/null)" ]); then
    echo "android"
    return
  fi

  case "$(uname -s)" in
    Linux*)  echo "linux" ;;
    Darwin*) echo "macos" ;;
    *)       error "Unsupported OS: $(uname -s). Please download manually from https://github.com/${REPO}/releases" ;;
  esac
}

detect_arch() {
  case "$(uname -m)" in
    x86_64|amd64) echo "X64" ;;
    aarch64|arm64) echo "ARM64" ;;
    *) error "Unsupported architecture: $(uname -m). Please download manually from https://github.com/${REPO}/releases" ;;
  esac
}

supports_x86_64_v3() {
  if [ -r /proc/cpuinfo ]; then
    cpu_flags=""
    while IFS=: read -r key val; do
      case "$key" in
        flags*)
          cpu_flags=" $val "
          break
          ;;
      esac
    done < /proc/cpuinfo
    if [ -n "$cpu_flags" ]; then
      for flag in avx avx2 bmi1 bmi2 f16c fma abm movbe xsave cx16 lahf_lm popcnt sse4_1 sse4_2 ssse3; do
        case "$cpu_flags" in
          *" $flag "*) ;;
          *) return 1 ;;
        esac
      done
      return 0
    fi
  fi
  if [ -x /lib64/ld-linux-x86-64.so.2 ]; then
    if /lib64/ld-linux-x86-64.so.2 --help 2>/dev/null | grep -q "x86-64-v3 (supported"; then
      return 0
    fi
  fi
  return 1
}

# ── Dependency checks ─────────────────────────────────────────────────────────

need_cmd() {
  if ! command -v "$1" > /dev/null 2>&1; then
    error "Required command not found: $1. Please install it and try again."
  fi
}

need_cmd curl

# ── Build download URL ────────────────────────────────────────────────────────

OS=$(detect_os)
ARCH=$(detect_arch)

case "$OS" in
  linux)
    if [ "$ARCH" = "X64" ] && supports_x86_64_v3; then
      ARCH="X64-v3"
    fi
    BINARY_NAME="pumpkin-${ARCH}-Linux"
    ;;
  macos)
    if [ "$ARCH" != "ARM64" ]; then
      error "Unsupported macOS architecture: $(uname -m). Only Apple Silicon (ARM64) builds are available."
    fi
    BINARY_NAME="pumpkin-ARM64-macOS"
    ;;
  android)
    if [ "$ARCH" != "ARM64" ]; then
      error "Unsupported Android architecture: $(uname -m). Only ARM64 (aarch64) builds are available."
    fi
    BINARY_NAME="pumpkin-aarch64-android"
    ;;
esac

if [ "$TAG" = "latest" ]; then
  BASE_URL="https://github.com/${REPO}/releases/latest/download"
else
  BASE_URL="https://github.com/${REPO}/releases/download/${TAG}"
fi
DOWNLOAD_URL="${BASE_URL}/${BINARY_NAME}"
CHECKSUMS_URL="${BASE_URL}/checksums.sha256"

# ── Download ──────────────────────────────────────────────────────────────────

info "Detected: ${OS} / ${ARCH}"
info "Downloading Pumpkin from GitHub releases..."

mkdir -p "$INSTALL_DIR"
DEST="${INSTALL_DIR}/pumpkin"

if [ -t 1 ]; then
  curl -fL --progress-bar -o "$DEST" "$DOWNLOAD_URL" || \
    error "Download failed. Check your internet connection or visit https://github.com/${REPO}/releases"
else
  curl -sSfL -o "$DEST" "$DOWNLOAD_URL" || \
    error "Download failed. Check your internet connection or visit https://github.com/${REPO}/releases"
fi

# ── Verify checksum ───────────────────────────────────────────────────────────

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$1" | sed 's/^.*= //'
  else
    return 1
  fi
}

if ACTUAL=$(sha256_of "$DEST"); then
  CHECKSUMS=$(curl -sSfL "$CHECKSUMS_URL") || { rm -f "$DEST"; error "Could not download checksums from ${CHECKSUMS_URL}"; }
  EXPECTED=$(printf '%s\n' "$CHECKSUMS" | while read -r hash name; do
    if [ "${name#\*}" = "$BINARY_NAME" ]; then echo "$hash"; break; fi
  done)
  [ -n "$EXPECTED" ] || { rm -f "$DEST"; error "No checksum found for ${BINARY_NAME}"; }
  if [ "$ACTUAL" != "$EXPECTED" ]; then
    rm -f "$DEST"
    error "SHA-256 mismatch for ${BINARY_NAME} (expected ${EXPECTED}, got ${ACTUAL}). Download removed."
  fi
  info "SHA-256 verified"
else
  info "No sha256sum/shasum/openssl found; skipping checksum verification"
fi

chmod +x "$DEST"

# ── Done ──────────────────────────────────────────────────────────────────────

success "Pumpkin installed to ${DEST}"
printf "\n"
info "To start your server, run:"
printf "  ${BOLD}cd %s && ./pumpkin${RESET}\n" "$INSTALL_DIR"
printf "\n"
info "Manage plugins with ppm (Pumpkin Package Manager):"
printf "  ${BOLD}curl -sSfL https://pumpkinmc.org/ppm.sh | sh${RESET}\n"
printf "\n"
info "Docs: https://docs.pumpkinmc.org/"
info "Issues: https://github.com/${REPO}/issues"
