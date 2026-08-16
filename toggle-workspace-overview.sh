#!/bin/bash

# Toggle Native Desktop Workspace Overview App
if pgrep -f "electron.*workspace-matrix-preview" > /dev/null; then
    pkill -f "electron.*workspace-matrix-preview"
else
    nohup /usr/bin/electron42 "$HOME/Projects/workspace-matrix-preview" >/dev/null 2>&1 & disown
fi
