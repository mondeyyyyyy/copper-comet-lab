#!/bin/bash
set -euo pipefail

echo "=== Delta Server Setup ==="

# Update system
apt-get update && apt-get upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

# Install PM2
npm install -g pm2

# Install PostgreSQL 16
apt-get install -y gnupg2
echo "deb https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" > /etc/apt/sources.list.d/pgdg.list
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc | gpg --dearmor -o /etc/apt/trusted.gpg.d/postgresql.gpg
apt-get update
apt-get install -y postgresql-16

# Install Nginx
apt-get install -y nginx

# Install Certbot
apt-get install -y certbot python3-certbot-nginx

# Create app directory
mkdir -p /opt/delta

# Create delta DB user
sudo -u postgres psql -c "CREATE USER delta WITH PASSWORD 'CHANGE_ME' CREATEDB;"
sudo -u postgres psql -c "CREATE DATABASE delta OWNER delta;"

echo ""
echo "=== Setup complete ==="
echo "Next steps:"
echo "1. Clone the repo to /opt/delta"
echo "2. Copy .env.example to .env and fill in values"
echo "3. Run: cd /opt/delta && npm install --legacy-peer-deps"
echo "4. Run: cd /opt/delta/services/senai-bridge && npm install"
echo "5. Run: npx prisma migrate deploy"
echo "6. Run: npm run build"
echo "7. Set up SSL: certbot --nginx -d getdelta.uk -d www.getdelta.uk"
echo "8. Copy deploy/nginx.conf to /etc/nginx/sites-available/delta"
echo "9. Run: pm2 start deploy/ecosystem.config.js"
echo "10. Run: pm2 save && pm2 startup"
