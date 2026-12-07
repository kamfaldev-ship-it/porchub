#!/bin/sh
# Active les notifications push en production : pg_net, secret, fonction Edge, réglage en base. Relançable (le secret est regénéré).
set -e
cd "$(dirname "$0")/.."
export SUPABASE_ACCESS_TOKEN="$(tr -d '[:space:]' < ~/.config/porchub/supabase.token)"
R=gljlqmjtzhpegqmoqzpj
SECRET="$(openssl rand -hex 32)"
npx supabase@latest db query --remote=$R --yes "create extension if not exists pg_net with schema extensions;" >/dev/null
npx supabase@latest secrets set PUSH_SECRET="$SECRET" --remote=$R --yes
npx supabase@latest functions deploy push --no-verify-jwt --remote=$R --yes
npx supabase@latest db query --remote=$R --yes "insert into public.push_settings values ('url','https://$R.supabase.co/functions/v1/push'),('secret','$SECRET') on conflict (key) do update set value=excluded.value;" >/dev/null
curl -s -w " → avec le secret : HTTP %{http_code}\n" -X POST -H "x-push-secret: $SECRET" https://$R.supabase.co/functions/v1/push
curl -s -o /dev/null -w "sans le secret : HTTP %{http_code} (401 attendu)\n" -X POST https://$R.supabase.co/functions/v1/push
