"""Phone notifications via ntfy (https://ntfy.sh): install the ntfy app and
subscribe to your topic. No account needed. Pick a long, unguessable topic
name, because anyone who knows it can read your messages."""

from __future__ import annotations

import logging
import urllib.request

log = logging.getLogger(__name__)


def send(server: str, topic: str | None, title: str, message: str) -> None:
    log.info("%s: %s", title, message)
    if not topic:
        return
    req = urllib.request.Request(
        f"{server.rstrip('/')}/{topic}",
        data=message.encode(),
        headers={"Title": title, "Tags": "broom"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=10).close()
    except OSError as e:  # never let a notification failure kill the watcher
        log.warning("notification failed: %s", e)
