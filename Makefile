# One check command for people, agents and CI.
# Needs Node.js 24.16 or newer. Some tests need macOS (sandbox-exec).
# There are no packages to install.

.PHONY: check layering build test

check: layering build test

# The rules and their failure messages are in tests/layering.test.js.
layering:
	node --test tests/layering.test.js

# Writes dist/index.html (git-ignored) and checks the bundled script parses.
build:
	npm run build

# Runs every test, the layering test included. Stop any running event bridge
# first.
test:
	npm test
