#!/bin/sh
cd "$(dirname "$0")" || exit 1
python3 "Install CORNER Arena.pyz" || { echo 'Check Python 3.8+ and the message above. Press Return to close.'; read -r answer; exit 1; }
