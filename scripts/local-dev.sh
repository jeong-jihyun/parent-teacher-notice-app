#!/usr/bin/env bash
# 로컬 시험 서버: 체험 DB(.local/db)로 http://localhost:3200 을 띄운다. 계정은 .local/test-accounts.txt
set -e
cd "$(dirname "$0")/.."
[ -d .local/db ] || npx tsx scripts/local-seed.mts
export DATABASE_URL="pglite:./.local/db"
export AUTH_SECRET="${AUTH_SECRET:-$(node -e 'console.log(require("crypto").randomBytes(32).toString("base64"))')}"
export AUTH_URL="http://localhost:3200"
export OPERATOR_EMAILS="operator@dajeong.test"
unset AUTH_GOOGLE_ID AUTH_KAKAO_ID AUTH_NAVER_ID RESEND_API_KEY
exec npx next dev -p 3200
