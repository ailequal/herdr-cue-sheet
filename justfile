# herdr-cue-sheet project commands. Run `just` to list them.

mod := "cue-sheet"
src := justfile_directory() / "mods" / mod
app_home := env("HERDR_APP_HOME", home_directory() / ".config/herdr-app")
dest := app_home / "mods" / mod
bin := justfile_directory() / "node_modules/.bin"

# list the available recipes
default:
    @just --list

# install the development tools (oxlint, oxfmt, TypeScript) at their locked versions
setup: _require-node
    npm ci

# copy the mod into the Herdr app folder, removing files the repository no longer has
install: _require-source
    mkdir -p "{{ dest }}"
    rsync -a --delete --exclude gpui-kit.d.ts --exclude jsconfig.json "{{ src }}/" "{{ dest }}/"

# remove the mod from the Herdr app folder
uninstall:
    rm -rf "{{ dest }}"

# install the mod, then load it once and report errors
check: install
    herdr-app check "{{ dest }}"

# show the Herdr app status, including mod errors
status:
    herdr-app status

# run the unit tests
test: _require-node
    node --test tests/

# lint the JavaScript with oxlint; warnings fail too
lint: _require-tools
    "{{ bin }}/oxlint" --deny-warnings

# apply the fixes oxlint can make by itself
lint-fix: _require-tools
    "{{ bin }}/oxlint" --fix

# format every file with oxfmt
format: _require-tools
    "{{ bin }}/oxfmt"

# report files that oxfmt would change
format-check: _require-tools
    "{{ bin }}/oxfmt" --check

# type-check the mod against the types of the installed Herdr app
typecheck: _require-tools _types
    "{{ bin }}/tsc" -p tsconfig.json

# run the tests, the linter, the format check and the type-check
verify: test lint format-check typecheck

# stop when the mod source folder does not exist
_require-source:
    @test -d "{{ src }}" || { echo "mods/{{ mod }} does not exist yet"; exit 1; }

# stop when Node.js is not the version package.json asks for: the current LTS
_require-node:
    @node -e 'const want = require("./package.json").engines.node.replace(/^\D+/, ""); const have = process.versions.node.split(".")[0]; if (have !== want) { console.error(`Node.js ${want} is required, found ${process.versions.node}`); process.exit(1); }'

# stop when the development tools are not installed
_require-tools: _require-node
    @test -x "{{ bin }}/oxlint" || { echo "The development tools are missing: run just setup"; exit 1; }

# let Herdr write its type file for a scratch copy of the mod, and keep it in types/
_types: _require-source
    #!/usr/bin/env sh
    set -eu
    scratch="$(mktemp -d)"
    trap 'rm -rf "$scratch"' EXIT
    cp -R "{{ src }}" "$scratch/{{ mod }}"
    herdr-app check "$scratch/{{ mod }}" >/dev/null
    mkdir -p types
    cp "$scratch/{{ mod }}/gpui-kit.d.ts" types/
