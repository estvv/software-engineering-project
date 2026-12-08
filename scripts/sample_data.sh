#!/usr/bin/env bash
# Sample data: a lunch rush on the real layout (T1-T8), through the public API.
# T1, T3, T4, T6, T7 occupied; T6 open to company; T3 leaving soon; T2, T5, T8 free.
# Usage: bash scripts/sample_data.sh [base URL]     (default http://localhost:3000)
# Check-ins made here end by themselves after 60 minutes (rule R2), or a staff
# member can free them at /staff.
set -euo pipefail
BASE="${1:-http://localhost:3000}/api/tables"

checkin() { curl -sf -X POST "$BASE/$1/checkin" | grep -o '"checkinToken":"[^"]*"' | cut -d'"' -f4; }
flag() { # table, token, route, field
  curl -sf -o /dev/null -X POST -H 'Content-Type: application/json' \
    -d "{\"checkinToken\":\"$2\",\"$4\":true}" "$BASE/$1/$3"
}

for t in T1 T4 T7; do
  checkin "$t" >/dev/null && echo "  $t occupied" || echo "  $t already occupied"
done
if tok=$(checkin T6); then flag T6 "$tok" company open && echo "  T6 occupied, open to company"; else echo "  T6 already occupied"; fi
if tok=$(checkin T3); then flag T3 "$tok" leaving leaving && echo "  T3 occupied, leaving soon"; else echo "  T3 already occupied"; fi
echo "Done: open ${1:-http://localhost:3000} to see the map."
