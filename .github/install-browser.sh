#!/usr/bin/env bash
# Installs the browser the tests drive with the system's libraries it needs (the Build workflow's plicea and
# plicea-large jobs). The libraries come from the Ubuntu mirrors, which stalled an install for twenty minutes and more
# on 2026-12-08 and were slow but moving on 2026-12-09.
#
# - apt itself gives up on a connection that stops answering for 30 seconds and tries it again, which is what ends a
#   stall; an attempt as a whole may take eight minutes, which a slow mirror needs.
# - An attempt that is ended also ends the apt-get and dpkg it started, waits until they are gone and leaves the
#   package database consistent: ending only npx left apt-get holding the dpkg lock, and every later attempt failed
#   at once on it (develop, 2026-12-09).
set -u
printf 'Acquire::http::Timeout "30";\nAcquire::https::Timeout "30";\nAcquire::Retries "3";\n' |
  sudo tee /etc/apt/apt.conf.d/99plicea-timeouts >/dev/null
for attempt in 1 2; do
  timeout -k 10 480 npx playwright install --with-deps chromium && exit 0
  echo "::warning::The browser's install took too long or failed (attempt $attempt)."
  sudo pkill -x apt-get || true
  sudo pkill -x dpkg || true
  for _ in $(seq 1 60); do
    pgrep -x apt-get >/dev/null || pgrep -x dpkg >/dev/null || break
    sleep 2
  done
  sudo dpkg --configure -a || true
done
exit 1
