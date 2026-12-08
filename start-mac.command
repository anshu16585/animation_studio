#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 22 or later is required. Install it from https://nodejs.org and try again."
  read -r _
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Installing dependencies, this happens only once..."
  npm install || { read -r _; exit 1; }
fi
npm start
