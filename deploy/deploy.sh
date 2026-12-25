#!/bin/bash
set -euo pipefail

DEPLOY_DIR="/opt/delta"
BRANCH="${1:-main}"

echo "=== Deploying Delta (branch: $BRANCH) ==="

cd "$DEPLOY_DIR"

# Pull latest
git fetch origin
git checkout "$BRANCH"
git pull origin "$BRANCH"

# Install dependencies
npm install --legacy-peer-deps
cd services/senai-bridge && npm install && cd ../..

# Run migrations
npx prisma migrate deploy
npx prisma generate

# Build
npm run build

# Restart
pm2 restart all

echo "=== Deploy complete ==="
