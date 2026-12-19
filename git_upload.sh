#!/usr/bin/env bash
# Commit and push the latest forecast data.
#   bash git_upload.sh [YYYYMMDD]
# Called by the Laamu mesh pipeline (Initialize.py) after each model run.
# Other PCs publish other atolls to this repository too, so the atoll list
# (data/index.js) is rebuilt from the folders after merging their work.
set -e
cd "$(dirname "$0")"
BRANCH=main

# Every day adds data to the git history, and GitHub asks that a repository
# stays under about 1 GB.  Set this to a size in MB (for example 600) to
# collapse the history automatically once the local .git passes it.
# 0 = never; the all-atoll pipeline (raalhu-maldives) already does this.
AUTO_SHRINK_MB=0

git add -A
if git diff --cached --quiet; then
    echo "Nothing new to upload."
    exit 0
fi
git commit -q -m "Forecast ${1:-$(date +%Y%m%d)}"

for try in 1 2 3 4 5 6; do
    git fetch -q origin "$BRANCH"
    if ! git rebase -q "origin/$BRANCH"; then
        # the only file two PCs both change is the atoll list: rebuild it
        python3 tools/build_index.py
        git add data/index.js
        GIT_EDITOR=true git rebase --continue || { git rebase --abort; echo "Could not merge; try again later."; exit 1; }
    fi
    python3 tools/build_index.py
    if ! git diff --quiet data/index.js; then git add data/index.js; git commit -q -m "Atoll list"; fi
    size_mb=$(du -sm .git | cut -f1)
    if [ "$AUTO_SHRINK_MB" -gt 0 ] && [ "$size_mb" -gt "$AUTO_SHRINK_MB" ]; then
        echo ".git is ${size_mb} MB - collapsing history"
        bash tools/shrink_repo.sh
        exit 0
    fi
    if git push -q origin "$BRANCH"; then echo "Uploaded."; exit 0; fi
    sleep $((10 + RANDOM % 20))
done
echo "Push failed after several tries."; exit 1
