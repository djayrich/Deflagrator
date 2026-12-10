#!/bin/bash
set -e
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1; then echo 'Node.js and npm are required.'; exit 1; fi
if [ ! -x node_modules/.bin/vite ]; then npm install; fi
exec npm run dev
