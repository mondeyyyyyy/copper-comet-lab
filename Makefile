# bolt — barebones browser. `make` builds, `make install` installs to PREFIX.
PREFIX  ?= /usr/local
RULES   ?= $(PREFIX)/share/bolt
PKGS     = gtk4 webkitgtk-6.0
CFLAGS  ?= -Os -pipe -ffunction-sections -fdata-sections -fno-asynchronous-unwind-tables -fno-ident
CFLAGS  += -std=c11 -Wall -Wextra $(shell pkg-config --cflags $(PKGS))
LDLIBS   = $(shell pkg-config --libs $(PKGS))
LDFLAGS += -Wl,-O1 -Wl,--as-needed -Wl,--gc-sections -Wl,--hash-style=gnu -s
HOSTS_URL = https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts

bolt: src/bolt.c
	$(CC) $(CFLAGS) -DBOLT_RULES_DIR='"rules"' $< -o $@ $(LDFLAGS) $(LDLIBS)

bolt-installed: src/bolt.c
	$(CC) $(CFLAGS) -DBOLT_RULES_DIR='"$(RULES)"' $< -o $@ $(LDFLAGS) $(LDLIBS)

# Refresh the block list. bolt notices the new file and recompiles it once.
rules:
	curl -fsSL $(HOSTS_URL) -o hosts.tmp
	python3 tools/gen-rules.py hosts.tmp > rules/blocklist.json
	rm -f hosts.tmp

install: bolt-installed
	install -Dm755 bolt-installed $(DESTDIR)$(PREFIX)/bin/bolt
	install -Dm644 rules/blocklist.json $(DESTDIR)$(RULES)/blocklist.json

clean:
	rm -f bolt bolt-installed

.PHONY: rules install clean
