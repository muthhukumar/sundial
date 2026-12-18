# Rust/Tauri needs the toolchain only (cargo, rustc) plus Node for the frontend.

.PHONY: install dev build test app run clean

install:          ## Install JS dependencies
	npm install

dev:              ## Run the app with hot reload
	npm run tauri dev

build:            ## Type-check (svelte-check) and build the frontend only
	npm run build

test:             ## Run analytics/wording tests and Rust backend tests
	npm test
	cargo test --manifest-path src-tauri/Cargo.toml

app:              ## Unsigned release .app (make run signs + installs) (src-tauri/target/release/bundle/macos)
	npm run app

run:              ## Release .app copied into /Applications and opened
	./scripts/install-macos.sh

clean:            ## Remove build output and the Rust debug cache
	rm -rf dist src-tauri/target/debug
