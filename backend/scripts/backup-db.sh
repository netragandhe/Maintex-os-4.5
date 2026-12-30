#!/usr/bin/env bash
# PlanForge / MaintenX OS v4.5 — Isolated Non-Destructive Database Backup Script (R52)
# Refuses to run against production unless ALLOW_PROD_BACKUP=true is explicitly exported.
set -euo pipefail

DB_URL="${DATABASE_URL:-}"
if [ -z "$DB_URL" ]; then
  echo "ERROR: DATABASE_URL is required." >&2
  exit 1
fi

if [[ "$DB_URL" == *"prod"* || "${NODE_ENV:-}" == "production" ]] && [ "${ALLOW_PROD_BACKUP:-}" != "true" ]; then
  echo "BLOCKED: Refusing to run backup script against a production environment without explicit ALLOW_PROD_BACKUP=true." >&2
  exit 2
fi

OUT_DIR="${1:-./backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${OUT_DIR}/planforge_backup_${STAMP}.dump"

echo "[backup-db] Dumping database to ${OUT_FILE}..."
pg_dump --format=custom --no-owner --no-privileges "$DB_URL" -f "$OUT_FILE"

if command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$OUT_FILE" > "${OUT_FILE}.sha256"
elif command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"
fi

echo "[backup-db] Backup completed: ${OUT_FILE}"
ls -lh "$OUT_FILE"
