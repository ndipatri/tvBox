#!/bin/bash
# Updates the video folders in ~/video-scheduler from this repo's
# playlists/ folder. Installed as ~/video-scheduler/sync.
#
#   sync            pull the latest from GitHub, then copy the videos
#   sync --no-pull  copy the videos from the repo as it is
#
# For each folder under playlists/ (halloween, halloween/grownup, ...):
#   - videos that are new or changed in the repo are copied in
#   - videos that are no longer in the repo are moved to
#     ~/video-scheduler/.removed/<folder>/, never deleted
# Inside a folder the repo has, a subfolder it no longer has is set aside
# too. Top-level folders that aren't in the repo are left alone.
#
# One sync runs at a time; one that starts while another is running skips.
# The player picks the changes up by itself; no restart needed.
# If GitHub can't be reached, it copies from the repo as it already is.
set -uo pipefail

repo="${VIDEO_SCHEDULER_REPO:-__REPO__}"
root="${VIDEO_SCHEDULER_ROOT:-$HOME/video-scheduler}"
src="$repo/playlists"
pull_timeout="${VIDEO_SCHEDULER_PULL_TIMEOUT:-60}"

log() { echo "$(date '+%m/%d/%Y, %-I:%M:%S %p')  sync: $*"; }

# The GitHub playlists (playlists/filters.json) go to the box as
# github-filters.json, written whole (a temp file renamed into place), only
# when they changed. With none in the repo, the box's copy goes too. The
# box's own playlists (filters.json) are never touched.
github_filters() {
  local from="$src/filters.json" to="$root/github-filters.json"
  if [ -f "$from" ]; then
    cmp -s "$from" "$to" && return 0
    if cp "$from" "$root/.github-filters.json.syncing" && mv -f "$root/.github-filters.json.syncing" "$to"; then
      log "Updated the GitHub playlists."
    else
      rm -f "$root/.github-filters.json.syncing"
      log "ERROR: Couldn't copy the GitHub playlists"
    fi
  elif [ -e "$to" ] && ! git -C "$repo" rev-parse --git-dir >/dev/null 2>&1; then
    # No repo at all (moved, or never cloned): that says nothing about the
    # playlists, so the box keeps the ones it has.
    log "Keeping the GitHub playlists: $repo isn't a git checkout."
  elif [ -e "$to" ]; then
    if rm -f "$to" && [ ! -e "$to" ]; then
      log "Removed the GitHub playlists (the repo has none)."
    else
      log "ERROR: Couldn't remove the GitHub playlists"
    fi
  fi
}

# A file of the repo that describes the box or its videos goes to the box
# whole, only when it changed. With none in the repo, the box's copy goes too.
#   copy_words <file in the repo> <its name on the box>
copy_words() {
  local from="$1" to="$root/$2"
  if [ -f "$from" ]; then
    cmp -s "$from" "$to" && return 0
    if ! { cp "$from" "$root/.$2.syncing" && mv -f "$root/.$2.syncing" "$to"; }; then
      rm -f "$root/.$2.syncing"
      log "ERROR: Couldn't copy $2"
    fi
  elif [ -e "$to" ] && git -C "$repo" rev-parse --git-dir >/dev/null 2>&1; then
    rm -f "$to"
  fi
}
descriptions() {
  copy_words "$src/videos.json" github-videos.json
  copy_words "$repo/README.md" github-guide.md
}

# Notes how a check of GitHub went, for about_box: note_check <reason it
# failed, or nothing>. `software` is the last commit that changed what runs
# on the box, as setup.sh notes of what it installs.
note_check() {
  local why worked=true
  why="$(printf '%s' "$1" | tr -d '\000-\037' | sed 's/\\/\\\\/g; s/"/\\"/g')"
  if [ -n "$why" ]; then why="\"$why\""; worked=false; else why=null; fi
  printf '{"checked":"%s","worked":%s,"why":%s,"commit":"%s","committed":"%s","software":"%s"}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$worked" "$why" \
    "$(git -C "$repo" log -1 --format=%h 2>/dev/null)" "$(git -C "$repo" log -1 --format=%cI 2>/dev/null)" \
    "$(git -C "$repo" log -1 --format=%H -- scheduler pages ':!scheduler/tests' 2>/dev/null)" > "$root/.github.json.syncing" &&
    mv -f "$root/.github.json.syncing" "$root/github.json" || log "ERROR: Couldn't note how the check of GitHub went"
}

is_video() {
  case "$1" in
    .*) return 1 ;;
    *.mp4 | *.MP4 | *.m4v | *.M4V | *.mov | *.MOV) return 0 ;;
    *) return 1 ;;
  esac
}

pull() {
  if ! git -C "$repo" rev-parse --git-dir >/dev/null 2>&1; then
    log "ERROR: $repo isn't a git checkout, so can't pull. Using the videos as they are."
    note_check "$repo isn't a git checkout"
    return
  fi
  local errors status
  errors="$(mktemp)"
  # Never wait on a password prompt; give up on a stalled transfer, and on a
  # pull that takes longer than $pull_timeout seconds in all (timeout ends
  # it with TERM, then KILL 5 seconds later; it leaves nothing running).
  GIT_TERMINAL_PROMPT=0 GIT_HTTP_LOW_SPEED_LIMIT=1000 GIT_HTTP_LOW_SPEED_TIME=20 \
    timeout --kill-after=5 "$pull_timeout" git -C "$repo" pull --ff-only --quiet 2>"$errors"
  status=$?

  local reason
  reason="$(tail -n 1 "$errors" | sed 's/^fatal: //')"
  if [ "$status" -eq 0 ]; then
    log "Pulled the latest from GitHub ($(git -C "$repo" log -1 --format=%h))."
    note_check ""
  else
    # 124: timeout ended it; 137: it had to be killed.
    if [ "$status" -eq 124 ] || [ "$status" -eq 137 ] || [ -z "$reason" ]; then
      reason="no answer within $pull_timeout seconds"
    fi
    log "Couldn't pull from GitHub ($reason). Using the videos already in the repo."
    note_check "$reason"
  fi
  rm -f "$errors"
}

copy_videos() {
  if [ ! -d "$src" ]; then
    log "No playlists/ folder in $repo yet; nothing to copy."
    github_filters
    descriptions
    return
  fi
  local copied=0 set_aside=0 dir name dest file base
  # The box's photos/ holds the uploads from the website: never the repo's.
  if [ -d "$src/photos" ]; then
    log "Skipping playlists/photos: that name is kept for uploads from the website."
  fi
  # Every folder under playlists/, at any depth: halloween, halloween/grownup...
  while IFS= read -r name; do
    [ "${name%%/*}" = photos ] && continue
    dir="$src/$name/"
    dest="$root/$name"
    mkdir -p "$dest"

    for file in "$dir"*; do
      base="$(basename "$file")"
      [ -f "$file" ] && is_video "$base" || continue
      cmp -s "$file" "$dest/$base" && continue
      # Copy under a hidden name, then rename into place in one step, so the
      # scheduler never sees (or plays) a half-copied file.
      if cp "$file" "$dest/.$base.syncing" && mv -f "$dest/.$base.syncing" "$dest/$base"; then
        log "Copied $name/$base"
        copied=$((copied + 1))
      else
        rm -f "$dest/.$base.syncing"
        log "ERROR: Couldn't copy $name/$base"
      fi
    done

    for file in "$dest"/*; do
      base="$(basename "$file")"
      [ -f "$file" ] && is_video "$base" || continue
      [ -e "$dir$base" ] && continue
      mkdir -p "$root/.removed/$name"
      mv -f "$file" "$root/.removed/$name/$base"
      log "Moved $name/$base to .removed/$name/ (no longer in the repo)"
      set_aside=$((set_aside + 1))
    done
  done < <(cd "$src" && find . -mindepth 1 -type d ! -path '*/.*' | sed 's|^\./||' | sort)

  # Inside a top-level folder the repo has (a season), a subfolder the repo
  # no longer has is set aside too, e.g. halloween/grownup deleted from the
  # repo. Top-level folders the repo doesn't have are left alone.
  local top
  while IFS= read -r name; do
    top="${name%%/*}"
    [ "$top" != photos ] && [ -d "$src/$top" ] && [ ! -d "$src/$name" ] || continue
    for file in "$root/$name"/*; do
      base="$(basename "$file")"
      [ -f "$file" ] && is_video "$base" || continue
      mkdir -p "$root/.removed/$name"
      mv -f "$file" "$root/.removed/$name/$base"
      log "Moved $name/$base to .removed/$name/ (folder no longer in the repo)"
      set_aside=$((set_aside + 1))
    done
  done < <(cd "$root" && find . -mindepth 2 -type d ! -path '*/.*' | sed 's|^\./||' | sort)

  github_filters
  descriptions
  log "Done: $copied copied, $set_aside moved aside."
}

# One sync at a time: the hourly timer and the website's Check for new videos now could
# otherwise both write the same video at once. The lock is released when this
# script ends, however it ends.
one_at_a_time() {
  mkdir -p "$root"
  exec 9>"$root/.sync.lock"
  if ! flock -n 9; then
    log "Skipped: another sync is already running."
    exit 0
  fi
}

case "${1:-}" in
  "") one_at_a_time; pull; copy_videos ;;
  --no-pull) one_at_a_time; copy_videos ;;
  -h | --help) sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//' ;;
  *) echo "Usage: sync [--no-pull]" >&2; exit 1 ;;
esac
