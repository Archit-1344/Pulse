#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p public
cp Festival-Replay.html public/index.html
cp THIRD_PARTY.txt public/THIRD_PARTY.txt
