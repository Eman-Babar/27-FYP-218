SRC_DIR := src
OUT_DIR := out

SOURCES := $(wildcard $(SRC_DIR)/*.md)
OUTPUTS := $(patsubst $(SRC_DIR)/%.md,$(OUT_DIR)/%.html,$(SOURCES))

.PHONY: all build check deps lint test coverage clean package ci serve

all: check test

node_modules: package.json package-lock.json
	npm ci
	@touch node_modules

deps: node_modules

lint: node_modules
	npm run --silent lint

$(OUT_DIR)/%.html: $(SRC_DIR)/%.md package-lock.json | $(OUT_DIR) node_modules
	@echo "  BUILD $< -> $@"
	@npm run --silent build -- $< $@

$(OUT_DIR):
	mkdir -p $@

check:
	@test -d "$(SRC_DIR)" || { echo "Error: source directory missing"; exit 1; }
	@test -n "$(SOURCES)" || { echo "Error: no .md files found"; exit 1; }
	@echo "Check passed: $(words $(SOURCES)) source file(s)"

build: $(OUTPUTS)

test: build
	@npm test --silent

coverage: build
	@mkdir -p coverage
	node --test --experimental-test-coverage \
	  --test-reporter=spec --test-reporter-destination=stdout \
	  --test-reporter=lcov --test-reporter-destination=coverage/lcov.info

clean:
	rm -rf $(OUT_DIR) coverage *.tgz

serve: build  ## run the site as a service (settings from the environment)
	node tools/server.js

package: test
	npm pack

ci: clean deps check lint test package
serve: build ## run the site as a service (settings from the environment)
	node tools/server.js
