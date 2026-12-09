#!/bin/bash
set -e

echo "==> Downloading Flutter SDK..."
if [ ! -d "_flutter" ]; then
  git clone https://github.com/flutter/flutter.git --depth 1 -b stable _flutter
fi

echo "==> Building Flutter Web Release..."
# Biến môi trường Vercel (không bắt buộc): GOOGLE_WEB_CLIENT_ID bật nút Google; API_BASE_URL đổi backend.
./_flutter/bin/flutter build web --release \
  ${GOOGLE_WEB_CLIENT_ID:+--dart-define=GOOGLE_WEB_CLIENT_ID=$GOOGLE_WEB_CLIENT_ID} \
  ${API_BASE_URL:+--dart-define=API_BASE_URL=$API_BASE_URL}

echo "==> Build finished successfully!"
