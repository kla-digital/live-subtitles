#!/bin/bash
# Double-click on the Mac: starts the local server, keeps the Mac awake, opens Chrome.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1

if [ ! -s openai-key.txt ]; then
  echo "Paste the OpenAI API key and press Enter (or just press Enter to use the Chrome engine only):"
  read -r -s KEY
  if [ -n "$KEY" ]; then printf '%s\n' "$KEY" > openai-key.txt; chmod 600 openai-key.txt; echo "Key saved in openai-key.txt."; fi
fi

( sleep 1; open -a "Google Chrome" "http://localhost:4173" ) &

if command -v node >/dev/null 2>&1; then
  echo "Leave this window open during the panel. Close it to stop."
  exec caffeinate -dims node server.mjs
else
  echo "Node.js was not found, so only the Chrome engine will work (install Node from nodejs.org for the OpenAI engine)."
  exec caffeinate -dims python3 -m http.server 4173 --bind 127.0.0.1
fi
