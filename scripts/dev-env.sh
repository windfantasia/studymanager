# From the project root, run: source scripts/dev-env.sh
# Keep changes local to this shell. Prefer tools already on PATH.
study_load_tools() {
  if [ -x "$PWD/.tools/bin/node" ] && [ -x "$PWD/.tools/bin/pnpm" ]; then
    export PATH="$PWD/.tools/bin:$PATH"
  fi
  local runtime="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies"
  local node_dir="/Applications/ChatGPT.app/Contents/Resources"
  if ! command -v node >/dev/null 2>&1; then
    if [ -x "$node_dir/node" ]; then
      export PATH="$node_dir:$PATH"
    elif [ -x "$runtime/node/bin/node" ]; then
      export PATH="$runtime/node/bin:$PATH"
    else
      echo 'Node.js 24가 필요합니다.' >&2
      return 1
    fi
  fi
  if ! command -v pnpm >/dev/null 2>&1; then
    if [ -x "$runtime/bin/fallback/pnpm" ] && [ -x "$runtime/node/bin/node" ]; then
      export PATH="$PATH:$runtime/bin/fallback"
    else
      echo 'pnpm 11.25.0이 필요합니다.' >&2
      return 1
    fi
  fi
  node --version && pnpm --version
}
study_load_tools
