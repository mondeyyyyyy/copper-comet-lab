#!/usr/bin/env python3
"""Build bolt's ad/tracker block list in WebKit content-blocker JSON.

Input: one or more hosts-format files ("0.0.0.0 ads.example.com") or plain
domain lists. Output: rules/blocklist.json.

Size matters for compile time, so the list is minimised:
  * subdomains of an already-blocked domain are dropped (the rule for
    example.com already matches ads.example.com);
  * a handful of generic cosmetic rules hide leftover ad slots.

Usage: tools/gen-rules.py hosts.txt [more.txt ...] > rules/blocklist.json
"""
import json
import re
import sys

SKIP = {"localhost", "localhost.localdomain", "local", "broadcasthost",
        "ip6-localhost", "ip6-loopback", "0.0.0.0", "127.0.0.1"}
DOMAIN = re.compile(r"^[a-z0-9_-]+(\.[a-z0-9_-]+)+$")

# Generic element hiding for ad slots that survive request blocking.
COSMETIC = ", ".join([
    "ins.adsbygoogle", ".adsbygoogle", "[id^='div-gpt-ad']", "[id^='google_ads_']",
    "[data-ad-slot]", ".ad-banner", ".ad-container",
] + [f"iframe[src*='{d}']" for d in (  # frames of major ad networks: blocked, so hide the hole
    "doubleclick.net", "googlesyndication.com", "adnxs.com", "criteo.com", "taboola.com",
    "outbrain.com", "rubiconproject.com", "pubmatic.com", "openx.net", "casalemedia.com",
    "adsrvr.org", "amazon-adsystem.com", "krxd.net", "moatads.com")])


def domains(paths):
    for p in paths:
        with open(p, encoding="utf-8", errors="ignore") as f:
            for line in f:
                line = line.split("#", 1)[0].strip().lower()
                if not line:
                    continue
                parts = line.split()
                d = parts[1] if len(parts) > 1 else parts[0]
                if d not in SKIP and DOMAIN.match(d):
                    yield d


def minimise(ds):
    keep = set()
    # Shortest first, so parents are seen before their subdomains.
    for d in sorted(set(ds), key=lambda x: x.count(".")):
        labels = d.split(".")
        if any(".".join(labels[i:]) in keep for i in range(1, len(labels) - 1)):
            continue
        keep.add(d)
    return sorted(keep)


def main():
    ds = minimise(domains(sys.argv[1:]))
    rules = [{
        # Unanchored ("://" rather than "^scheme://"): compiles ~30% smaller.
        "trigger": {"url-filter": "://([^/:]*\\.)?" + re.escape(d) + "[:/]"},
        "action": {"type": "block"},
    } for d in ds]
    rules.append({"trigger": {"url-filter": ".*"},
                  "action": {"type": "css-display-none", "selector": COSMETIC}})
    json.dump(rules, sys.stdout, separators=(",", ":"))
    print(f"{len(ds)} domains -> {len(rules)} rules", file=sys.stderr)


if __name__ == "__main__":
    main()
