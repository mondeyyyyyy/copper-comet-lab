#!/usr/bin/env python3
"""Build bolt's built-in ad/tracker block list, rules/domains.z.

Input: hosts-format files ("0.0.0.0 ads.example.com") or plain domain lists.

The list is made as small as possible, since it is compiled into bolt:
  * subdomains of an already-blocked domain are dropped (the rule for
    example.com already matches ads.example.com);
  * each domain is written with its labels reversed ("com.example.ads") and
    the list sorted, so neighbours share long beginnings;
  * each line starts with one byte: how many characters it shares with the
    line before. Only the rest follows, then "\\n";
  * the whole thing is zlib-compressed.
bolt turns it into WebKit content-blocker rules the first time it runs.

Usage: tools/gen-rules.py hosts.txt [more.txt ...] > rules/domains.z
"""
import re
import sys
import zlib

SKIP = {"localhost", "localhost.localdomain", "local", "broadcasthost",
        "ip6-localhost", "ip6-loopback", "0.0.0.0", "127.0.0.1"}
DOMAIN = re.compile(r"^[a-z0-9_-]+(\.[a-z0-9_-]+)+$")


def domains(paths):
    for p in paths:
        with open(p, encoding="utf-8", errors="ignore") as f:
            for line in f:
                line = line.split("#", 1)[0].strip().lower()
                if not line:
                    continue
                parts = line.split()
                for d in parts[1:] if len(parts) > 1 else parts:
                    if d not in SKIP and DOMAIN.match(d) and len(d) <= 253:
                        yield d


def minimise(ds):
    keep = set()
    # Shortest first, so parents are seen before their subdomains.
    for d in sorted(set(ds), key=lambda x: x.count(".")):
        labels = d.split(".")
        if any(".".join(labels[i:]) in keep for i in range(1, len(labels) - 1)):
            continue
        keep.add(d)
    return keep


def encode(ds):
    out, prev = bytearray(), b""
    for d in sorted(".".join(d.split(".")[::-1]).encode() for d in ds):
        n = 0
        while n < min(len(prev), len(d), 255) and prev[n] == d[n]:
            n += 1
        out += bytes([n]) + d[n:] + b"\n"
        prev = d
    return zlib.compress(bytes(out), 9)


def main():
    ds = minimise(domains(sys.argv[1:]))
    data = encode(ds)
    sys.stdout.buffer.write(data)
    print(f"{len(ds)} domains, {len(data)} bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
