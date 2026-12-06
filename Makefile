# bolt: `make` builds ./bolt, a single file with the ad block list inside.
# `make install` copies it to PREFIX/bin. `make rules` refreshes the list.
PREFIX  ?= /usr/local
PKGS     = gtk4 webkitgtk-6.0 libsecret-1 liblzma
# X11 (optional): keeps the floating video window above other windows.
X11     := $(shell pkg-config --exists x11 && echo x11)
PKGS    += $(X11)
CFLAGS  ?= -Os -pipe -ffunction-sections -fdata-sections -fno-asynchronous-unwind-tables -fno-ident \
           -fno-plt -fcf-protection=none
CFLAGS  += -std=c11 -Wall -Wextra $(shell pkg-config --cflags $(PKGS)) $(if $(X11),-DHAVE_X11)
LDLIBS   = $(shell pkg-config --libs $(PKGS))
LDFLAGS += -Wl,-O1 -Wl,--as-needed -Wl,--gc-sections -Wl,--hash-style=gnu -s
HOSTS_URL = https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts

bolt: src/bolt.c rules/domains.z
	$(CC) $(CFLAGS) $< -o $@ $(LDFLAGS) $(LDLIBS)

# Refresh the block list, then rebuild. bolt recompiles it once on next launch.
rules:
	curl -fsSL $(HOSTS_URL) -o hosts.tmp
	python3 tools/gen-rules.py hosts.tmp > rules/domains.z
	rm -f hosts.tmp
	$(MAKE) bolt

install: bolt
	install -Dm755 bolt $(DESTDIR)$(PREFIX)/bin/bolt

clean:
	rm -f bolt

.PHONY: rules install clean
