#!/usr/bin/env bash
# Lance base, source locale, API et site, sur 127.0.0.1 uniquement.  serve.sh DOSSIER_BUILD
set -e; B=$1; H=$(cd "$(dirname "$0")/.." && pwd)
sudo systemctl start postgresql; for i in $(seq 30); do sudo -u postgres psql -c 'select 1' >/dev/null 2>&1 && break; sleep 1; done
sudo -u postgres psql -qc "create role demo login superuser password 'demo'" -c "create database demo owner demo"
export SPRING_DATASOURCE_URL='jdbc:postgresql://127.0.0.1:5432/demo?reWriteBatchedInserts=true' SPRING_DATASOURCE_USERNAME=demo SPRING_DATASOURCE_PASSWORD=demo SERVER_PORT=8082 SERVER_ADDRESS=127.0.0.1 PGPASSWORD=demo
nohup python3 $H/dashboard.py $B/data/dash.json >/tmp/dash.log 2>&1 &
nohup java -Xmx3g -jar $B/app.jar >/tmp/back.log 2>&1 &
(cd $B/front && PORT=3000 HOSTNAME=127.0.0.1 nohup node server.js >/tmp/front.log 2>&1 &)
for i in $(seq 90); do curl -s -o /dev/null http://127.0.0.1:8082/ && break; sleep 1; done
psql -h 127.0.0.1 -U demo demo -v ON_ERROR_STOP=1 -q -f $B/data/seed.sql >/dev/null
[ -f $H/capture/extra.sql ] && psql -h 127.0.0.1 -U demo demo -v ON_ERROR_STOP=1 -q -f $H/capture/extra.sql >/dev/null
curl -s -o /dev/null -w 'site %{http_code}\n' http://127.0.0.1:3000/login
