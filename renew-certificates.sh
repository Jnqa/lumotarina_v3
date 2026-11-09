#!/usr/bin/env bash
set -Eeuo pipefail

cd /lumotarina

docker compose -f docker-compose.prod.yml run --rm certbot renew \
  --webroot --webroot-path=/var/www/certbot

docker compose -f docker-compose.prod.yml exec -T nginx-proxy nginx -s reload
