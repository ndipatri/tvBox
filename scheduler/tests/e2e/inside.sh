#!/bin/bash
# The end-to-end rehearsal itself, run as root inside the box-like container
# by box.e2e.sh. The repo is mounted read-only at /src, the fakes at
# /opt/e2e-fakes. Prints PASS/FAIL per check; exits 1 if any failed.
set -uo pipefail

E=/tmp/e2e
REPO=/home/pi/tvBox
VIDEOS=/home/pi/video-scheduler
LOG=$VIDEOS/scheduler.log
SITE=http://localhost:8080
mkdir -p "$E/frames" && chmod 777 "$E" "$E/frames" && : > "$E/calls" && chmod 666 "$E/calls" # the fakes run as pi too

passed=0
failed=0
check() { # name command...
  local name="$1"; shift
  if "$@"; then echo "PASS  $name"; passed=$((passed + 1));
  else echo "FAIL  $name"; failed=$((failed + 1)); fi
}
# Waits up to $1 seconds for a command to succeed.
within() {
  local end=$((SECONDS + $1)); shift
  until "$@"; do [ $SECONDS -ge $end ] && return 1; sleep 1; done
}
status() { curl -fsS "$SITE/api/status" | node -pe 'JSON.parse(require("fs").readFileSync(0)).status'; }
post() { curl -sS -X POST -H 'Content-Type: application/json' -d "$2" "$SITE$1"; }
logged() { grep -qF -- "$1" "$LOG"; }
# What is on the screen, as sway has it (fakes/screen.js).
screen() { node /opt/e2e-fakes/screen.js "$@"; }
turned_to() { [ "$(screen turned)" = "$1" ]; }
frames_like() { screen like "$E/frames" "$@"; } # r g b [R G B of the top] -> the sizes of the frames near it
frames() { ls "$E/frames" | wc -l; }
moving() { local n; n=$(frames); sleep 2; [ "$(frames)" -gt "$n" ]; } # something is being drawn
running() { ps -u pi -o comm= | grep -cE '^(sway|swaybg|mpv)$'; } # of what the player starts
export E SITE LOG
export -f status logged screen turned_to frames_like frames moving running

echo "== The box's software"
echo "   $(. /etc/os-release; echo "$PRETTY_NAME"), $(uname -m)"
echo "   node $(node -v), $(mpv --version | head -1 | cut -d' ' -f1-2), ffmpeg $(dpkg-query -W -f='${Version}' ffmpeg)"

echo "== The repo the box will clone, with small test clips for videos"
TESTREPO="$E/testrepo"
cp -a /src "$TESTREPO"
rm -rf "$TESTREPO/.git" "$TESTREPO/playlists"/*/
mkdir -p "$TESTREPO/playlists/halloween/grownup"
clip() { # file colour: 2 s, portrait, H.264 like the real videos
  ffmpeg -loglevel error -f lavfi -i "color=c=$2:s=108x192:d=2" -r 24 -pix_fmt yuv420p "$1"
}
clip "$TESTREPO/playlists/halloween/a.mp4" orange
clip "$TESTREPO/playlists/halloween/b.mp4" purple
clip "$TESTREPO/playlists/halloween/grownup/c.mp4" lime
echo "not a video" > "$TESTREPO/playlists/halloween/broken.mp4"
echo '{"halloween/a.mp4":{"title":"Orange","shows":"An orange clip.","length":"0:02"}}' > "$TESTREPO/playlists/videos.json"
# A repo folder with the uploads' name, which sync must leave alone.
mkdir -p "$TESTREPO/playlists/photos"
clip "$TESTREPO/playlists/photos/x.mp4" white
# The copy keeps the Mac's file owner, which git (run as root here) would
# otherwise refuse as "dubious ownership".
git config --system --add safe.directory '*'
git -C "$TESTREPO" init -q -b main && git -C "$TESTREPO" add -A && \
  git -C "$TESTREPO" -c user.name=e2e -c user.email=e2e@example.com commit -qm e2e
chown -R pi: "$TESTREPO"

echo "== A card's first-boot files, made by cards/ (as make-cards.js does)"
mkdir -p "$E/card"
node -e '
  const cards = require("/src/cards/cloud-init.js");
  const fs = require("fs");
  const files = cards.buildCard(cards.prepareAnswers({
    user: "pi", password: "rehearsal password", timezone: "America/New_York", sshKey: null,
    wifi: { ssid: "Pumpkin Patch", password: "hunter22", country: "US" },
    repoUrl: process.argv[1] }), "tvbox");
  for (const [f, text] of Object.entries(files)) fs.writeFileSync("/tmp/e2e/card/" + f, text);
' "$TESTREPO"
check "cloud-init accepts the card's user-data" \
  bash -c "cloud-init schema --config-file '$E/card/user-data' > '$E/schema.out' 2>&1 || { cat '$E/schema.out'; false; }"
check "cloud-init accepts the card's network-config" \
  bash -c "cloud-init schema --schema-type network-config --config-file '$E/card/network-config' > '$E/schema.out' 2>&1 || { cat '$E/schema.out'; false; }"
# What cloud-init's write_files does with the card's user-data on first boot.
python3 - "$E/card/user-data" <<'PY'
import os, sys, yaml
for f in yaml.safe_load(open(sys.argv[1]))["write_files"]:
    os.makedirs(os.path.dirname(f["path"]), exist_ok=True)
    open(f["path"], "w").write(f["content"])
    os.chmod(f["path"], int(f.get("permissions", "0644"), 8))
PY
check "the card installs the first-boot script, its settings and its service" \
  test -x /usr/local/sbin/tvbox-firstboot -a -f /etc/tvbox/firstboot.conf -a -f /etc/systemd/system/tvbox-firstboot.service
check "systemd accepts the first-boot service" \
  bash -c "! systemd-analyze verify --man=no /etc/systemd/system/tvbox-firstboot.service 2>&1 | grep -v 'Failed to determine\|Running in a container' | grep -q ."

echo "== First boot: tvbox-firstboot (clones the repo, runs sudo bash scheduler/setup.sh)"
env PATH="/opt/e2e-fakes:$PATH" TVBOX_FIRSTBOOT_DONE="$E/firstboot-done" /usr/local/sbin/tvbox-firstboot > "$E/setup.out" 2>&1
setup_status=$?
sed 's/^/   /' "$E/setup.out"
check "a card's first-boot script installs, clones and sets up the box" \
  test $setup_status -eq 0 -a -f "$E/firstboot-done" -a -d "$REPO/.git"
check "setup finishes without an error" test $setup_status -eq 0
if [ $setup_status -ne 0 ]; then
  echo; echo "$passed passed, $failed failed (stopped: nothing after setup can work)"
  exit 1
fi
check "setup copies the player and website to /opt/tvbox" \
  test -f /opt/tvbox/player.js -a -f /opt/tvbox/website.js -a -f /opt/tvbox/logic.js -a -f /opt/tvbox/mpv.js -a -f /opt/tvbox/screen.js -a -f /opt/tvbox/tied.js -a -f /opt/tvbox/config.js -a -f /opt/tvbox/media_size.js -a -f /opt/tvbox/tilt.js -a -f /opt/tvbox/power_sensor.js -a -f /opt/tvbox/address_code.js -a -f /opt/tvbox/pages.js -a -f /opt/tvbox/mcp.js -a -f /opt/tvbox/chat.js -a -f /opt/tvbox/chat-port.js -a -f /opt/tvbox/chat-anthropic.js -a -f /opt/tvbox/chat-openai.js -a -f /opt/tvbox/chat-page.js -a -f /opt/tvbox/form.js -a -f /opt/tvbox/chat-form.js -a -f /opt/tvbox/chat-settings.js -a -f /opt/tvbox/list.js -a -f /opt/tvbox/chat-log.js -a -f /opt/tvbox/pages/designs.json -a -f /opt/tvbox/icons/chat-180.png -a -f /opt/tvbox/chat-app/files.json
check "setup installs and enables the three units" \
  grep -q "systemctl enable tvbox.service tvbox-sync.timer" "$E/calls"
check "systemd accepts the units" \
  bash -c "! systemd-analyze verify --man=no /etc/systemd/system/tvbox.service /etc/systemd/system/tvbox-sync.service /etc/systemd/system/tvbox-sync.timer 2>&1 | grep -v 'Failed to determine\|Running in a container\|Assignment outside' | grep -q ."
check "setup installs what has the screen, and what puts its terminal in front, and no desktop" \
  bash -c "command -v sway >/dev/null && command -v grim >/dev/null && test -x /usr/bin/chvt && ! command -v foot >/dev/null"
check "setup's first sync copies the videos over" \
  test -f "$VIDEOS/halloween/a.mp4" -a -f "$VIDEOS/halloween/grownup/c.mp4"
check "setup's first sync pulls the latest from the repo" logged "Pulled the latest from GitHub"
check "setup installs the log rule, and logrotate accepts it" \
  bash -c "test -f /etc/logrotate.d/tvbox && ! logrotate -d /etc/logrotate.d/tvbox 2>&1 | grep -qi 'error'"

check "setup's first sync brings the GitHub playlists, owned by pi, and no custom ones" \
  bash -c "test \"\$(stat -c %U '$VIDEOS/github-filters.json')\" = pi && grep -q 'Halloween grownup' '$VIDEOS/github-filters.json' && test ! -e '$VIDEOS/filters.json' && logged 'Updated the GitHub playlists.'"

echo "== Adding photos: no PIN"
check "first boot asks for no upload PIN and saves none" \
  bash -c "! grep -qi 'upload.PIN' '$E/setup.out' && test ! -e '$VIDEOS/upload-pin'"
check "setup makes the photos folder" test -d "$VIDEOS/photos"
check "sync skips the repo's playlists/photos" \
  bash -c "logged 'Skipping playlists/photos: that name is kept for uploads from the website.' && test ! -e '$VIDEOS/photos/x.mp4'"
pin="$(cat "$VIDEOS/chat-pin")"
check "setup makes a PIN only its user can read" test "$(stat -c '%a %U' "$VIDEOS/chat-pin")" = "600 pi" -a "${#pin}" = 6
check "setup says where the PIN is and not what it is" \
  bash -c "grep -qF 'cat ~/video-scheduler/chat-pin' '$E/setup.out' && ! grep -qF '$pin' '$E/setup.out'"
echo 4321 > "$VIDEOS/upload-pin" # as an older setup left it
env PATH="/opt/e2e-fakes:$PATH" SUDO_USER=pi bash "$REPO/scheduler/setup.sh" < /dev/null > "$E/setup2.out" 2>&1
check "setup run again removes an old upload PIN and says so" \
  bash -c "test ! -e '$VIDEOS/upload-pin' && grep -q 'The upload PIN is no longer used, so it was removed.' '$E/setup2.out'"
check "a second setup keeps the PIN" \
  bash -c "test \"\$(cat '$VIDEOS/chat-pin')\" = '$pin' && ! grep -qF '$pin' '$E/setup2.out'"

echo "== The player, as tvbox.service runs it (website on 8080 instead of 80)"
# Keys an older box kept for its pages: gone once the player starts.
sudo -u pi mkdir -p "$VIDEOS/pages" && echo '{"cafe":"abc"}' | sudo -u pi tee "$VIDEOS/pages/.keys.json" >/dev/null
# A box as it was until playlists held their photos and videos: with tags.
sudo -u pi bash -c "
  ffmpeg -loglevel error -f lavfi -i color=c=gray:s=96x160 -frames:v 1 '$VIDEOS/photos/00001-old.jpg'
  echo '{\"filters\":[{\"name\":\"Old days\",\"anyOf\":[\"babies\",\"halloween\",\"halloween-grownup\"],\"except\":[\"halloween-grownup\"],\"schedule\":[]}]}' > '$VIDEOS/filters.json'
  echo '{\"tags\":{\"photos/00001-old.jpg\":[\"babies\",\"beach\",\"portrait\"]}}' > '$VIDEOS/tags.json'
  echo '{\"tags\":[\"babies\"],\"filters\":[],\"setAt\":1,\"expires\":null,\"untilCleared\":true}' > '$VIDEOS/override.json'"
# What systemd would provide: /run/tvbox, and the clock set from the network.
# And a TV: the player looks for /dev/cec* by name, and fakes/cec-ctl answers.
touch /dev/cec0
mkdir -p /run/tvbox && chown pi: /run/tvbox
touch "$E/clock-set"
sed -i -e "s|webPort: 80,|webPort: 8080,|" -e "s|clockFile: '/run/systemd/timesync/synchronized',|clockFile: '$E/clock-set',|" /opt/tvbox/config.js
sudo -u pi -H env PATH="/opt/e2e-fakes:/usr/bin:/bin" node /opt/tvbox/player.js >> "$LOG" 2>&1 &
player=$!
node /opt/e2e-fakes/screen.js frames "$E/frames" & # what is on the screen, from here on

check "the player starts and logs its playlists" within 90 logged "Playlists: Old days, beach, Halloween kid, Halloween grownup, Thanksgiving, New Year, Christmas"
check "the website answers with a status" within 60 bash -c "[ -n \"\$(curl -fsS $SITE/api/status 2>/dev/null)\" ]"
check "its playlists changed over from tags, logged" \
  logged "Playlists: they hold their photos and videos themselves now, not by tags, and play what they did. New, from tags no playlist had: beach."
check "each holds what it played, the shape tag is an orientation, and the tags are gone" node -e '
  const read = (f) => JSON.parse(require("fs").readFileSync(process.argv[1] + "/" + f, "utf8"));
  const { filters, without_tags } = read("filters.json");
  const [old, beach] = ["Old days", "beach"].map((n) => filters.find((f) => f.name === n));
  const is = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const photo = "photos/00001-old.jpg";
  process.exit(without_tags === true && is(old.folders, ["halloween"]) && is(old.items, [photo]) && is(beach.items, [photo]) &&
    is(read("orientation.json"), { [photo]: "portrait" }) && !require("fs").existsSync(process.argv[1] + "/tags.json") ? 0 : 1);' "$VIDEOS"
check "the files as they were are kept" bash -c "grep -q anyOf '$VIDEOS/.before-playlists-without-tags/filters.json' && grep -q babies '$VIDEOS/.before-playlists-without-tags/tags.json' && test -f '$VIDEOS/.before-playlists-without-tags/override.json'"
check "a pick of a tag ended" bash -c "logged 'Ending an override that names a tag (babies)' && test ! -e '$VIDEOS/override.json'"
echo "   $(post /api/show '{"filters":["Old days"],"until":"cleared"}')"
check "the changed playlist plays its photo" within 60 logged "Old days: playing 00001-old.jpg"
check "and its folder's videos" within 60 logged "Old days: playing b.mp4"
check "but not those it left out" bash -c "! logged 'Old days: playing c.mp4'"
echo "   $(post /api/schedule '{}')"
echo "   $(post /api/filters/remove '{"name":"beach"}')"
echo "   $(post /api/filters/remove '{"name":"Old days","uploads":["photos/00001-old.jpg"]}')"
check "a playlist is deleted with its photo, logged" \
  bash -c "test ! -e '$VIDEOS/photos/00001-old.jpg' && ! grep -q 'Old days' '$VIDEOS/filters.json' && logged 'Removed photos/00001-old.jpg with the playlist Old days'"
rm -f "$VIDEOS/photos/.last-number" # so the uploads below count from 1
check "there is no page at /advanced" bash -c "[ \$(curl -s -o /dev/null -w '%{http_code}' $SITE/advanced) = 404 ]"
check "the easy page loads at the box's address" bash -c "curl -fsS $SITE/ | grep -q 'Put them on the TV'"

check "the log says where the pages are" logged "Pages: http://$(hostname).local:8090/"
echo "== Using the website: Halloween grownup, until switched back"
echo "   $(post /api/show '{"filters":["Halloween grownup"],"until":"cleared"}')"
check "the status follows the website" within 20 bash -c '[ "$(status)" = "Halloween grownup (override until cleared)" ]'
check "mpv plays the first video" within 90 logged "Halloween grownup: playing a.mp4"
check "mpv moves on to the next videos" within 120 logged "Halloween grownup: playing c.mp4"
# It can't be measured, so it's left out (the other clips being the TV's shape), logged once.
check "the broken video is left out and logged once" \
  bash -c "[ \$(grep -c 'WARNING: Leaving out broken.mp4 in Halloween grownup' '$LOG') -eq 1 ]"
check "the clips are drawn" within 10 bash -c '[ -n "$(frames_like 0 255 0)" ]'
picture="$E/tv.jpg"
check "See the TV gives a picture of it" \
  bash -c "curl -fsS -D '$E/tv.head' $SITE/api/tv -o '$picture' && grep -qi '^content-type: image/jpeg' '$E/tv.head'"
size="$(ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 "$picture")"
colour="$(ffmpeg -loglevel error -i "$picture" -vf scale=1:1 -f rawvideo -pix_fmt rgb24 - | od -An -tu1 | xargs)"
echo "   the picture: ${size/,/ x } pixels, colour (r g b) $colour"
check "it is the whole screen, upright for a TV on its side, and says so" bash -c "[ '$size' = 1080,1920 ] && grep -qi '^x-turned: 0' '$E/tv.head'"
check "it shows one of the clips' colours" node -e "
  const [r, g, b] = '$colour'.split(' ').map(Number);
  const near = (c) => Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < 90;
  process.exit([[255, 165, 0], [128, 0, 128], [0, 255, 0]].some(near) ? 0 : 1);"

echo "== The log is rotated while the player runs"
logrotate -f /etc/logrotate.d/tvbox
check "rotating keeps the old log as scheduler.log.1" grep -q "Playlists: " "$VIDEOS/scheduler.log.1"
check "the new log starts empty" test "$(stat -c %s "$LOG")" -lt 2000

echo "== Black, then back to the schedule"
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
check "black shows in the status" within 20 bash -c '[ "$(status)" = "black (override until cleared)" ]'
check "after rotating, the player keeps writing to the log" within 20 logged "Now showing: black (override until cleared)"
check "the rotated log has no gap of empty bytes" bash -c "tr -d '\\000' < '$LOG' | cmp -s - '$LOG'"
sleep 3
before=$(ls "$E/frames" | wc -l); sleep 4; after=$(ls "$E/frames" | wc -l)
check "no frames are drawn while black" test "$before" -eq "$after"
check "asked for a picture of a black TV, it says that it is black" bash -c "curl -s $SITE/api/tv | grep -qF '\"black\":true'"
echo "   $(post /api/schedule '{}')"
check "back to schedule removes the override" within 10 test ! -e "$VIDEOS/override.json"
check "the status leaves the override" within 20 bash -c '! status | grep -q override'
# What a tap on Play in the chat writes (it needs an AI to show the list), with a near end.
now=$(date +%s%3N)
echo "{\"filters\":[\"Christmas\"],\"setAt\":$now,\"expires\":$((now + 20000)),\"orSchedule\":true,\"untilCleared\":false}" > "$VIDEOS/override.json"
check "a pick with two ends plays" within 10 bash -c 'status | grep -q "^Christmas (override"'
check "and ends by itself at the first" within 40 bash -c '! status | grep -q override'

echo "== An agent's tools (MCP)"
agent() { # method params [curl options...] -> the box's answer
  local method="$1" params="$2"; shift 2
  curl -sS -X POST "$@" -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$method\",\"params\":$params}" "$SITE/mcp"
}
export -f agent
check "an agent connects" bash -c "agent initialize '{\"protocolVersion\":\"2025-11-25\",\"capabilities\":{}}' | grep -qF '\"protocolVersion\":\"2025-11-25\"'"
check "and is given the tools" bash -c "agent tools/list '{}' | grep -qF '\"name\":\"see_tv\"'"
echo "   $(agent tools/call '{"name":"play","arguments":{"playlists":["Christmas"],"until":"cleared"}}')"
check "its play shows in the status" within 20 bash -c '[ "$(status)" = "Christmas (override until cleared)" ]'
check "and is logged as an agent's" logged 'Agent: play {"playlists":["Christmas"],"until":"cleared"}'
refused="$(agent tools/call '{"name":"back_to_schedule","arguments":{}}' -o /dev/null -w '%{http_code}' -H 'Origin: http://example.com')"
check "another website can't use the tools" test "$refused" = 403 -a -e "$VIDEOS/override.json"
echo "   $(agent tools/call '{"name":"back_to_schedule","arguments":{}}')"
check "its back_to_schedule ends the pick" within 20 bash -c '! status | grep -q override'
check "it is told what each video shows" bash -c "agent tools/call '{\"name\":\"what_can_play\",\"arguments\":{}}' | grep -qF 'An orange clip'"
echo "   $(agent tools/call '{"name":"play","arguments":{"items":["halloween/a.mp4"],"until":"cleared"}}')"
check "one video by itself shows in the status" within 20 bash -c '[ "$(status)" = "halloween/a.mp4 (override until cleared)" ]'
check "and plays" within 20 logged 'halloween/a.mp4: playing a.mp4'
agent tools/call '{"name":"back_to_schedule","arguments":{}}' > /dev/null
check "it can read about the box" bash -c "agent tools/call '{\"name\":\"about_box\",\"arguments\":{}}' | tee /dev/stderr | grep -qF 'needs_setup\\\": false'"
check "and its guide" bash -c "agent tools/call '{\"name\":\"read_guide\",\"arguments\":{\"section\":\"Everyday tasks\"}}' | grep -qF 'ssh tvbox.local'"

echo "== The owner's chat"
app="$(curl -fsS "$SITE/api/chat" | sed -E 's/.*"app":"([0-9a-f]{16})".*/\1/')"
check "its page opens the app" bash -c "curl -fsS $SITE/chat | grep -qF '/chat-app/$app/'"
check "which is given compressed" bash -c "curl -fsS -D - -o /dev/null -H 'Accept-Encoding: gzip' '$SITE/chat-app/$app/main.dart.js' | grep -qi 'content-encoding: gzip'"
check "and another version of it isn't there" bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' '$SITE/chat-app/0000000000000000/main.dart.js')\" = 404 ]"
check "and isn't set up" bash -c "curl -fsS $SITE/api/chat | grep -qF '\"ready\":false'"
# Anthropic's address is this computer here, where nothing answers: the made-up
# key goes nowhere, and it is as if the internet were down.
echo "127.0.0.1 api.anthropic.com" >> /etc/hosts
phone=$(printf 'ab%.0s' {1..32}) # the number a phone made for itself
chat="$(curl -sS -X POST -d '{"provider":"anthropic","key":"made-up"}' -H "X-Chat-Pass: $phone" "$SITE/api/chat/setup")"
echo "   $chat"
check "a key without the PIN is refused" grep -qF "isn't the PIN" <<< "$chat"
check "and isn't kept" test ! -e "$VIDEOS/chat.json"
chat="$(curl -sS -X POST -d "{\"provider\":\"anthropic\",\"key\":\"made-up\",\"pin\":\"$pin\"}" -H "X-Chat-Pass: $phone" "$SITE/api/chat/setup")"
echo "   $chat"
check "a key that can't be checked is refused in words" test "$chat" = "{\"error\":\"The box can't reach Anthropic right now. Check its internet and try again.\"}"
check "and isn't kept" test ! -e "$VIDEOS/chat.json"
check "and the TV goes on" bash -c '[ -n "$(status)" ]'
check "a file for its form needs a phone's number" bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' -X POST --data-binary film '$SITE/api/chat/file?form=x&part=y&name=a.mp4')\" = 400 ]"
check "and nothing of it is kept" test ! -e "$VIDEOS/chat-files"
check "a tap on its list needs a phone's number" bash -c "[ \"\$(curl -s -o /dev/null -w '%{http_code}' -X POST -d '{\"id\":\"x\",\"button\":\"y\"}' '$SITE/api/chat/tap')\" = 400 ]"
check "a file that was never picked can't be added" bash -c "agent tools/call '{\"name\":\"add_uploads\",\"arguments\":{\"files\":[\"chat-0\"],\"playlists\":[\"Christmas\"]}}' | grep -qF 'No file called chat-0'"

echo "== Photos and videos added from a phone"
upload() { # file name -> the website's answer
  curl -sS -X POST --data-binary "@$1" "$SITE/api/uploads?name=$2"
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
# A plain portrait photo, a photo stored sideways with EXIF orientation 6
# (turn 90° clockwise to show it, which puts its white end on top), a PNG whose top half is see-through, and
# an HEVC clip as a phone records.
ffmpeg -loglevel error -f lavfi -i "color=c=red:s=96x160" -frames:v 1 "$E/red.jpg"
ffmpeg -loglevel error -f lavfi -i "color=c=green:s=160x96,drawbox=w=32:c=white:t=fill" -frames:v 1 "$E/sideways-plain.jpg"
node -e '
  // Insert an APP1 Exif segment (orientation 6) right after the JPEG start.
  const fs = require("fs");
  const jpg = fs.readFileSync(process.argv[1]);
  const tiff = Buffer.from([0x4d,0x4d,0,0x2a, 0,0,0,8, 0,1, 0x01,0x12, 0,3, 0,0,0,1, 0,6,0,0, 0,0,0,0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  fs.writeFileSync(process.argv[2], Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]));
' "$E/sideways-plain.jpg" "$E/sideways.jpg"
ffmpeg -loglevel error -f lavfi -i "color=c=blue:s=96x160,format=rgba,geq=r=0:g=0:b=255:a='if(lt(Y,80),0,255)'" -frames:v 1 "$E/half.png"
hevc_ok=0
# Not grep -q: it stops reading early, which pipefail counts as a failure.
if ffmpeg -hide_banner -encoders 2>/dev/null | grep libx265 >/dev/null; then
  ffmpeg -loglevel error -f lavfi -i "color=c=yellow:s=108x192:d=2" -r 24 -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p "$E/hevc.mp4" && hevc_ok=1
fi

check "a batch check with no PIN is ready" \
  bash -c "curl -sS -X POST -d '{\"files\":[{\"name\":\"a.jpg\",\"bytes\":10}]}' '$SITE/api/uploads/check' | grep -q 'Ready to add 1 file.'"
echo "   $(upload "$E/red.jpg" Red.JPG)"
check "an upload with no PIN is added and logged" \
  bash -c "test -f '$VIDEOS/photos/00001-red.jpg' && logged 'Uploaded photos/00001-red.jpg'"
echo "   $(upload "$E/sideways.jpg" Sideways.jpg)"
echo "   $(upload "$E/half.png" Half.png)"
[ $hevc_ok -eq 1 ] && echo "   $(upload "$E/hevc.mp4" Phone.mp4)"
check "the website lists the uploads in order" bash -c "
  curl -fsS $SITE/api/uploads | node -e '
    const d = JSON.parse(require(\"fs\").readFileSync(0));
    const names = d.uploads.map((u) => u.name);
    process.exit(names[0] === \"00001-red.jpg\" && names[1] === \"00002-sideways.jpg\" && names[2] === \"00003-half.png\" ? 0 : 1);'"
small() { # upload -> the size and middle colour of its small picture
  curl -fsS "$SITE/api/uploads/picture?name=$1" -o "$E/small.jpg" || return
  ffprobe -v error -show_entries stream=width,height -of csv=p=0 "$E/small.jpg"
  ffmpeg -nostdin -loglevel error -i "$E/small.jpg" -vf "crop=2:2,scale=1:1" -frames:v 1 -f rawvideo -pix_fmt rgb24 - |
    od -An -tu1 | awk '{ print ($1 > 150 ? "R" : "-") ($2 > 90 ? "G" : "-") ($3 > 150 ? "B" : "-") }'
}
check "a photo's small picture has its colour and shape" grep -qx '30[78],512 R--' <<<"$(small 00001-red.jpg | xargs)"
check "a phone's sideways photo comes out upright" grep -qx '30[78],512 -G-' <<<"$(small 00002-sideways.jpg | xargs)"
[ $hevc_ok -eq 1 ] && check "a phone's video gives a frame" grep -qx '288,512 RG-' <<<"$(small 00004-phone.mp4 | xargs)"
check "an agent sees an upload" grep -qF '"mimeType":"image/jpeg"' <<<"$(agent tools/call '{"name":"see_uploads","arguments":{"names":["photos/00001-red.jpg"]}}')"
echo "   $(upload <(printf '#EXTM3U\n%s\n' "$E/red.jpg") List.jpg)"
echo "   $(upload <(printf '\377\330 not a photo') Broken.jpg)"
fake="$(curl -fsS "$SITE/api/uploads" | grep -o '[0-9]*-list.jpg')"; broken="$(curl -fsS "$SITE/api/uploads" | grep -o '[0-9]*-broken.jpg')"
check "a playlist named as a photo shows nothing" test "$(code "$SITE/api/uploads/picture?name=$fake")" = 500
check "a broken photo's log line says why" \
  bash -c "test $(code "$SITE/api/uploads/picture?name=$broken") = 500 && grep -q 'small picture of photos/$broken: .*JPEG' '$LOG'"
for gone in "$fake" "$broken"; do curl -sS -o /dev/null -X POST -d "{\"name\":\"$gone\"}" "$SITE/api/uploads/remove"; done
check "and no copies are left" bash -c '! ls -d /tmp/tvbox-small-* 2>/dev/null'
check "the website sends an upload with a range" \
  test "$(code -H 'Range: bytes=0-9' "$SITE/photos/00001-red.jpg")" = 206

list_version() { curl -fsS $SITE/api/filters | node -p 'JSON.parse(require("fs").readFileSync(0)).version'; }
echo "   $(post /api/filters '{"filters":[{"name":"Uploads","uploads_after":0},{"name":"Favorites"}],"version":"'"$(list_version)"'"}' | head -c 60)"
echo "   $(post /api/show '{"filters":["Uploads"],"until":"cleared"}')"
check "a playlist of all that people add shows in the status" within 20 bash -c '[ "$(status)" = "Uploads (override until cleared)" ]'
check "the uploads play in order" within 60 logged "Uploads: playing 00002-sideways.jpg"
mpv_get() { # property -> its value now, from the box's mpv
  node -e '
    const c = require("net").connect("/run/tvbox/mpv.sock");
    c.on("connect", () => c.write(JSON.stringify({ command: ["get_property", process.argv[1]], request_id: 7 }) + "\n"));
    let buf = "";
    c.on("data", (d) => { buf += d; for (const l of buf.split("\n")) { try { const m = JSON.parse(l); if (m.request_id === 7) { console.log(m.data); process.exit(0); } } catch (e) {} } });
    setTimeout(() => process.exit(1), 3000);' "$1"
}
panscan_is() { [ "$(mpv_get panscan)" = "$1" ]; }
export -f mpv_get panscan_is
check "a photo fills the screen (mpv's panscan is 1 while it plays)" panscan_is 1
check "each photo stays on screen about 10 seconds" node -e '
  const log = require("fs").readFileSync(process.argv[1], "utf8").split("\n");
  const when = (name) => { const l = log.find((x) => x.includes("Uploads: playing " + name)); return l && Date.parse(l.split("  ")[0]); };
  const gap = (when("00002-sideways.jpg") - when("00001-red.jpg")) / 1000;
  console.log("   red.jpg to sideways.jpg: " + gap + " s");
  process.exit(gap >= 8 && gap <= 15 ? 0 : 1);' "$LOG"
check "the see-through PNG plays" within 30 logged "Uploads: playing 00003-half.png"
if [ $hevc_ok -eq 1 ]; then
  check "the HEVC clip plays" within 60 logged "Uploads: playing 00004-phone.mp4"
  check "a video is fitted whole (mpv's panscan is 0 while it plays)" panscan_is 0
  sleep 3
  check "the HEVC clip isn't skipped" bash -c "! grep -q 'ERROR: Skipping 00004-phone.mp4' '$LOG'"
else
  echo "   (this ffmpeg has no libx265: no HEVC clip to try)"
fi
check "no hardware-decoder probing errors are logged" bash -c "! grep -qi 'libcuda\|vulkan' '$LOG'"
sideways="$(frames_like 0 128 0 255 255 255)"
echo "   the sideways photo's frames: ${sideways:-none}"
check "a photo stored sideways (EXIF orientation 6) comes out upright, filling the screen" test "$sideways" = "108,192"
# Its top half is see-through, so the middle that is looked at is half blue.
check "behind a see-through PNG it is black" test -n "$(frames_like 0 0 127 0 0 0)"
if [ $hevc_ok -eq 1 ]; then
  check "the HEVC clip draws frames" test -n "$(frames_like 255 255 0)"
fi

# Remove a photo just after it comes on, so it has most of its 10 seconds
# left: if the next one starts within 5 seconds, the removal moved mpv on.
lines=$(grep -c 'Uploads: playing' "$LOG")
within 15 bash -c "[ \$(grep -c 'Uploads: playing' '$LOG') -gt $lines ]"
playing="$(grep -o 'Uploads: playing [^ ]*' "$LOG" | tail -1 | cut -d' ' -f3)"
errors_before=$(grep -c 'ERROR' "$LOG")
echo "   removing $playing: $(curl -sS -X POST -d "{\"name\":\"$playing\"}" "$SITE/api/uploads/remove")"
check "removing the upload on screen deletes it and logs it" \
  bash -c "test ! -e '$VIDEOS/photos/$playing' && logged 'Removed photos/$playing'"
check "the next upload comes on at once after the removed one" within 5 bash -c "
  tail -n +\$(grep -n 'Removed photos/$playing' '$LOG' | tail -1 | cut -d: -f1) '$LOG' | grep 'Uploads: playing' | grep -qv '$playing'"
# A full round of the uploads left, so a stale queue entry would be reached.
sleep 35
check "removing it logs no error, even a round later" test "$(grep -c 'ERROR' "$LOG")" -eq "$errors_before"
echo "   $(post /api/schedule '{}')"
uploads_before="$(ls -A "$VIDEOS/photos")"

echo "== What playlists hold"
up1="$(ls "$VIDEOS/photos" | head -1)"
up2="$(ls "$VIDEOS/photos" | sed -n 2p)"
echo "   $(post /api/filters/items "{\"name\":\"Favorites\",\"add\":[\"photos/$up1\",\"photos/$up2\"]}")"
check "photos are put in a playlist, logged" \
  bash -c "grep -q 'photos/$up1' '$VIDEOS/filters.json' && logged 'Playlist Favorites: 2 put in.'"
check "the website lists the uploads with their playlists" bash -c "
  curl -fsS $SITE/api/items | node -e '
    const d = JSON.parse(require(\"fs\").readFileSync(0));
    const u = d.items.find((i) => i.path === \"photos/$up1\");
    process.exit(u && u.playlists.includes(\"Favorites\") && u.orientation === \"automatic\" && d.items.every((i) => i.path.startsWith(\"photos/\")) ? 0 : 1);'"
github_code="$(curl -s -o /dev/null -w '%{http_code}' -X POST -d '{"names":["halloween/grownup/c.mp4"],"orientation":"landscape"}' "$SITE/api/orientations")"
check "a video from GitHub can't be given an orientation" test "$github_code" = 400
errors_before=$(grep -c 'ERROR' "$LOG")
echo "   $(post /api/show '{"filters":["Favorites"],"until":"cleared"}')"
check "Favorites shows in the status" within 20 bash -c '[ "$(status)" = "Favorites (override until cleared)" ]'
check "Favorites plays the first favorite" within 30 logged "Favorites: playing $up1"
check "Favorites plays the next favorite" within 30 logged "Favorites: playing $up2"
# Take out whatever is on screen: the other favorite comes on at once.
on_screen="$(grep -o 'Favorites: playing [^ ]*' "$LOG" | tail -1 | cut -d' ' -f3)"
if [ "$on_screen" = "$up1" ]; then next="$up2"; else next="$up1"; fi
lines=$(grep -c "Favorites: playing $next" "$LOG")
echo "   $(post /api/filters/items "{\"name\":\"Favorites\",\"remove\":[\"photos/$on_screen\"]}")"
check "taking out the photo on screen moves on to the next favorite" \
  within 8 bash -c "[ \$(grep -c 'Favorites: playing $next' '$LOG') -gt $lines ]"
check "Favorites logs no error" test "$(grep -c 'ERROR' "$LOG")" -eq "$errors_before"
# One favorite left, a photo: it stays on screen as the same playlist entry
# (no reload every 10 seconds, which flashed black).
held_id="$(mpv_get playlist/0/id)"
sleep 15
check "a lone photo is held on screen, not reloaded (the same single mpv entry 15 s later)" \
  bash -c "[ \"\$(mpv_get playlist-count)\" = 1 ] && [ \"\$(mpv_get playlist/0/id)\" = '$held_id' ] && [ \"\$(mpv_get path)\" = '$VIDEOS/photos/$next' ] && panscan_is 1"
echo "   $(post /api/orientations "{\"names\":[\"photos/$next\"],\"orientation\":\"landscape\"}")"
check "set to landscape, it leaves the portrait TV black" within 10 bash -c '[ "$(mpv_get playlist-count)" = 0 ]'
echo "   $(post /api/orientations "{\"names\":[\"photos/$next\"],\"orientation\":\"automatic\"}")"
check "and set back to automatic, it plays again" within 10 bash -c "[ \"\$(mpv_get path)\" = '$VIDEOS/photos/$next' ]"
echo "   $(post /api/show '{"filters":["Favorites","Halloween grownup"],"until":"cleared"}')"
check "two playlists play together" within 20 bash -c '[ "$(status)" = "Favorites + Halloween grownup (override until cleared)" ]'
check "the mix plays the second one's video too" within 60 logged "Favorites + Halloween grownup: playing c.mp4"
echo "   $(post /api/filters '{"filters":[{"name":"Uploads","was":"Uploads"},{"name":"Best","was":"Favorites"}],"version":"'"$(list_version)"'"}' | head -c 60)"
check "a playlist that is on is renamed on the TV too" within 20 bash -c '[ "$(status)" = "Best + Halloween grownup (override until cleared)" ]'
echo "   $(post /api/schedule '{}')"
echo "   $(post /api/filters/remove '{"name":"Best"}')"
check "a playlist is deleted, and its photos stay" bash -c "! grep -q Best '$VIDEOS/filters.json' && test -s '$VIDEOS/photos/$up1' -a -s '$VIDEOS/photos/$up2'"
filters_version="$(curl -fsS $SITE/api/filters | node -p 'JSON.parse(require("fs").readFileSync(0)).version')"
saved="$(curl -sS -X POST -H 'Content-Type: application/json' \
  -d '{"filters":[{"name":"Rehearsal","folders":["halloween"],"schedule":[{"from":"01-01","to":"12-31"}]},{"name":"Uploads"}],"version":"'"$filters_version"'"}' \
  "$SITE/api/filters")"
echo "   $saved"
check "a saved custom playlist comes first among the choices" bash -c "
  curl -fsS $SITE/api/choices | node -e '
    const d = JSON.parse(require(\"fs\").readFileSync(0));
    process.exit(d.filters.join() === \"Rehearsal,Uploads,Halloween kid,Halloween grownup,Thanksgiving,New Year,Christmas\" ? 0 : 1);'"
clash_code="$(curl -s -o /dev/null -w '%{http_code}' -X POST -d '{"filters":[{"name":"Thanksgiving","folders":["thanksgiving"],"schedule":[{"from":"01-01","to":"12-31"}]}]}' "$SITE/api/filters")"
check "a custom playlist can't take a GitHub playlist's name" test "$clash_code" = 400
# The version from before Rehearsal was saved: a page opened earlier.
stale_code="$(curl -s -o /dev/null -w '%{http_code}' -X POST -d '{"filters":[],"version":"'"$filters_version"'"}' "$SITE/api/filters")"
check "playlists from an out-of-date page are refused, logged, and nothing is lost" bash -c "
  [ '$stale_code' = 409 ] && grep -q Rehearsal $VIDEOS/filters.json && logged 'Playlists not saved: they had changed since they were read.'"
check "a playlist scheduled all year plays" within 20 bash -c '[ "$(status)" = "Rehearsal (scheduled all day)" ]'
check "a video after the photos is fitted whole again (panscan back to 0)" \
  within 30 bash -c "logged 'Rehearsal: playing' && panscan_is 0"

echo "== Turning the TV"
check "setup installs gpiod and lets the box's user read the pins, for a tilt switch" \
  bash -c "command -v gpioget >/dev/null && id -nG pi | tr ' ' '\n' | grep -qx gpio"
check "with the tilt switch off (as shipped), the box never warns about one" bash -c "! logged \"Couldn't read the tilt switch\""
turn_from=$(($(wc -l < "$LOG") + 1))
check "the website says the TV is portrait at first" bash -c "curl -fsS $SITE/api/screen | grep -q '\"portrait\"'"
echo "   $(post /api/screen '{"orientation":"landscape"}')"
check "turning the TV to landscape turns all that is on it to 0 degrees, logged" \
  within 10 bash -c "turned_to 0 && logged 'Screen: landscape (the picture turned 0 degrees).'"
# The Rehearsal playlist's clips are all portrait (measured from their MP4
# headers): with nothing landscape, the screen goes black, and it says so.
check "with no landscape clip in the playlist, the screen is black, logged" \
  within 10 bash -c "logged 'Nothing in Rehearsal is landscape. Showing black until something is, or the TV is turned back.' && [ \"\$(mpv_get playlist-count)\" = 0 ]"
ffmpeg -loglevel error -y -f lavfi -i "color=c=cyan:s=160x96" -frames:v 1 "$E/wide.jpg"
echo "   $(upload "$E/wide.jpg" Wide.jpg)"
wide="$(ls "$VIDEOS/photos" | grep -- '-wide.jpg$')"
uploads_before="$(ls -A "$VIDEOS/photos")" # for the sync check below, which must leave it alone
echo "   $(post /api/show '{"filters":["Uploads"],"until":"cleared"}')"
check "with the TV landscape, only the landscape upload plays, held and filling the screen" \
  within 20 bash -c "logged 'Uploads: playing $wide' && [ \"\$(mpv_get playlist-count)\" = 1 ] && [ \"\$(mpv_get path)\" = '$VIDEOS/photos/$wide' ] && panscan_is 1"
check "and is drawn upright, the whole screen wide" within 10 bash -c '[ "$(frames_like 0 255 255)" = "192,108" ]'
echo "   $(post /api/screen '{"orientation":"portrait"}')"
check "turning it back to portrait turns the picture to 270 degrees again" \
  within 10 turned_to 270
check "back in portrait, the portrait uploads play again, not the landscape one" \
  within 15 bash -c "[ \"\$(mpv_get playlist-count)\" -gt 1 ] && [ \"\$(mpv_get path)\" != '$VIDEOS/photos/$wide' ]"
echo "   $(post /api/schedule '{}')"
# (The rehearsal's broken.mp4 may be skipped meanwhile: that error is expected.)
check "turning the TV logs no error" bash -c "! tail -n +$turn_from '$LOG' | grep 'ERROR' | grep -qv 'Skipping broken.mp4'"

echo "== The address code on the TV"
CODE=/run/tvbox/address-code.json
code_up() { [ -f $CODE ] && node -e 'process.exit(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).showing ? 0 : 1)' $CODE; }
export CODE
export -f code_up
check "setup installs qrencode, for the address code" bash -c "command -v qrencode >/dev/null"
site_url="$(curl -fsS $SITE/api/address-code | node -pe 'JSON.parse(require("fs").readFileSync(0)).url')"
check "the website gives the box's address, and the code is on at first" \
  bash -c "curl -fsS $SITE/api/address-code | grep -q '\"show\":true' && [[ '$site_url' =~ ^http://[0-9.]+:8080/$ ]]"
# Logged as the first item started, so maybe before the log was rotated above.
check "the address code is of the chat, logged" within 20 bash -c "cat '$LOG'* | grep -qF 'Address code: ${site_url}chat'"
check "the code is a QR code" \
  bash -c "size=\$(node -pe 'JSON.parse(require(\"fs\").readFileSync(\"$CODE\",\"utf8\")).size || 232'); [ \$((size * size * 4)) = \$(stat -c %s /run/tvbox/address-code.bgra) ] && ffmpeg -loglevel error -y -f rawvideo -pix_fmt bgra -s \${size}x\${size} -i /run/tvbox/address-code.bgra $E/code.png && [ \"\$(cd $E && node -e '
    // A dark finder pattern in the corner, light around it: the first row of the code proper.
    const { execFileSync } = require(\"child_process\");
    const raw = execFileSync(\"ffmpeg\", [\"-loglevel\", \"error\", \"-i\", \"code.png\", \"-f\", \"rawvideo\", \"-pix_fmt\", \"gray\", \"-\"]);
    const n = Math.sqrt(raw.length), m = n / 29;
    process.stdout.write(raw[0] > 200 && raw[Math.floor(2.5 * m) * n + Math.floor(2.5 * m)] < 50 ? \"ok\" : \"no\");
  ')\" = ok ]"
echo "   $(post /api/show '{"filters":["Uploads"],"until":"cleared"}')"
check "the code is drawn as photos play, at the bottom-right of the portrait TV" \
  within 30 bash -c "code_up && grep -q '\"x\":940,\"y\":1780' $CODE"
check "and is there in the picture of the TV, as it was made" within 10 node -e '
  const { execFileSync } = require("child_process");
  const grey = (...args) => execFileSync("ffmpeg", ["-loglevel", "error", ...args, "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
  execFileSync("curl", ["-fsS", "-o", "/tmp/e2e/code-on-tv.jpg", process.env.SITE + "/api/tv"]);
  const on = grey("-i", "/tmp/e2e/code-on-tv.jpg", "-vf", "crop=116:116:940:1780");
  const made = grey("-i", "/tmp/e2e/code.png");
  const off = on.reduce((sum, v, i) => sum + Math.abs(v - made[i]), 0) / made.length;
  console.log("   it differs by " + off.toFixed(1) + " of 255");
  process.exit(made.length === 116 * 116 && off < 15 ? 0 : 1);'
sleep 12 # past the next item
check "and it is still up after the next photo starts" code_up
echo "   $(post /api/address-code '{"show":false}')"
sleep 3
check "switched off on the website, the code is taken away" bash -c "! code_up && curl -fsS $SITE/api/address-code | grep -q '\"show\":false'"
echo "   $(post /api/address-code '{"show":true}')"
check "switched back on, it is drawn again within seconds" within 6 code_up
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
check "on a black screen, the code is taken away" within 5 bash -c "! code_up"
echo "   $(post /api/address-code '{"onDark":true}')"
check "with Keep the address up when the screen is dark, it is drawn on that black" within 8 code_up
echo "   $(post /api/address-code '{"onDark":false}')"
check "and switched off again, it goes" within 5 bash -c "! code_up"
echo "   $(post /api/schedule '{}')"

echo "== The time and weather strip on the TV"
STRIP=/run/tvbox/strip.json
strip_up() { [ -f $STRIP ] && node -e 'process.exit(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).showing ? 0 : 1)' $STRIP; }
# Up, with the time as its first line, at the bottom-left.
strip_placed() { strip_up && node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); process.exit(/^\d{1,2}:\d\d [AP]M$/.test(s.lines[0]) && s.x === 24 && s.y === 1896 ? 0 : 1)' $STRIP; }
export STRIP
export -f strip_up strip_placed
check "setup installs the DejaVu fonts, for the strip" test -f /usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
strip_from=$(($(wc -l < "$LOG") + 1))
echo "   $(post /api/overlay '{"show":true}')"
check "switched on on the website, it is saved and logged" \
  bash -c "curl -fsS $SITE/api/overlay | grep -q '\"show\":true' && grep -qF 'Time and weather: on.' '$LOG'"
echo "   $(post /api/show '{"filters":["Uploads"],"until":"cleared"}')"
sleep 4
check "with no place, no strip is drawn" bash -c "! strip_up"
# A place written straight to the box (no lookup in the rehearsal); the
# weather may not come, but the time line is drawn by the real mpv.
sudo -u pi bash -c "echo '{\"show\":true,\"place\":{\"name\":\"Portland\",\"region\":\"Oregon\",\"country\":\"United States\",\"latitude\":45.52,\"longitude\":-122.68}}' > $VIDEOS/overlay.json"
check "with a place, the strip is drawn as photos play, at the bottom-left of the portrait TV" within 10 strip_placed
check "and its words are in the picture of the TV" within 10 node -e '
  // Light and dark where the time is, on a photo of one colour.
  const { execFileSync } = require("child_process");
  execFileSync("curl", ["-fsS", "-o", "/tmp/e2e/strip-on-tv.jpg", process.env.SITE + "/api/tv"]);
  const grey = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "/tmp/e2e/strip-on-tv.jpg", "-vf", "crop=180:100:24:1796", "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
  const spread = Math.max(...grey) - Math.min(...grey);
  console.log("   from dark to light: " + spread);
  process.exit(spread > 60 ? 0 : 1);'
check "mpv takes the strip without an error" bash -c "! tail -n +$strip_from '$LOG' | grep 'ERROR' | grep -qv 'Skipping broken.mp4'"
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
check "on a black screen, the strip is taken away" within 5 bash -c "! strip_up"
echo "   $(post /api/overlay '{"show":false}')"
echo "   $(post /api/schedule '{}')"

echo "== The easy page: a visitor adds a photo under their name"
visitor="$(curl -sS -X POST -d '{"name":"Aunt  Sue","files":[{"name":"red.jpg","bytes":10}]}' "$SITE/api/uploads/check" | node -pe 'JSON.parse(require("fs").readFileSync(0)).guest')"
check "the visitor's name is what their playlist will be called" test "$visitor" = "Aunt Sue"
check "a name the box uses is refused" \
  bash -c "curl -sS -X POST -d '{\"name\":\"Christmas\",\"files\":[{\"name\":\"a.jpg\",\"bytes\":10}]}' '$SITE/api/uploads/check' | grep -q 'That name is taken by the box'"
saved_name() { node -pe 'JSON.parse(require("fs").readFileSync(0)).saved'; }
first="$(curl -sS -X POST --data-binary "@$E/red.jpg" "$SITE/api/uploads?name=visitor.jpg&guest=Aunt%20Sue" | saved_name)"
echo "   added $first"
check "the visitor's upload is in a playlist with their name, logged" \
  bash -c "curl -fsS $SITE/api/items | grep -qF '$first' && grep -q '\"Aunt Sue\"' $VIDEOS/filters.json && grep -qE 'Uploaded photos/[0-9]+-visitor.jpg \(0.0 MB\) for Aunt Sue' '$LOG'"
echo "   $(post /api/visitor/play "{\"guest\":\"Aunt Sue\",\"keep\":[\"$first\"]}")"
check "the visitor's playlist plays, and only that" within 30 bash -c "logged 'Aunt Sue: playing' && status | grep -q '^Aunt Sue (override until cleared)'"
second="$(curl -sS -X POST --data-binary "@$E/red.jpg" "$SITE/api/uploads?name=again.jpg&guest=aunt%20sue" | saved_name)"
echo "   $(post /api/visitor/play "{\"guest\":\"aunt sue\",\"keep\":[\"$second\"]}")"
check "a second visit under the same name leaves only the new picture" \
  bash -c "test ! -e '$VIDEOS/photos/$first' && test -e '$VIDEOS/photos/$second' && logged 'Removed photos/$first (Aunt Sue added new pictures)'"
check "and plays it" within 30 bash -c "logged 'Aunt Sue: playing $second'"
echo "   $(post /api/schedule '{}')"

echo "== Check for new videos now, and the recent activity"
uploads_before="$(ls -A "$VIDEOS/photos")" # the visitor's photo included
syncs_before=$(grep -c "sync: Done:" "$LOG")
echo "   $(post /api/sync '{}')"
check "Check for new videos now starts a sync that finishes in the log" \
  within 60 bash -c "[ \$(grep -c 'sync: Done:' '$LOG') -gt $syncs_before ]"
check "Check for new videos now leaves the uploads alone" test "$(ls -A "$VIDEOS/photos")" = "$uploads_before"
check "the website shows the log's last lines" bash -c "
  curl -fsS $SITE/api/log | node -e '
    const l = JSON.parse(require(\"fs\").readFileSync(0)).lines;
    process.exit(l.length > 0 && l.length <= 20 && l.some((x) => x.includes(\"sync: Done:\")) ? 0 : 1);'"
# Hold the sync lock as a running sync would, then start another.
sudo -u pi bash -c 'exec 9>/home/pi/video-scheduler/.sync.lock; flock 9; sleep 20' &
holder=$!
sleep 1
sudo -u pi -H /home/pi/video-scheduler/sync >> "$LOG" 2>&1
check "a second sync while one runs is skipped" logged "Skipped: another sync is already running."
kill $holder 2>/dev/null; pkill -u pi -x sleep 2>/dev/null

echo "== A GitHub playlist turned off on this box"
echo "   $(post /api/github-filters '{"name":"Christmas","on":false}')"
check "turning Christmas off on the box saves it and logs it" bash -c "
  grep -q Christmas $VIDEOS/github-filters-off.json && logged 'GitHub playlist Christmas: off on this box.'"
check "the website lists Christmas as off" bash -c "curl -fsS $SITE/api/filters | grep -qF '\"off\":[\"Christmas\"]'"
echo "   $(post /api/github-filters '{"name":"Christmas","on":true}')"
check "turning it back on is logged" logged 'GitHub playlist Christmas: on.'
echo "== A GitHub playlist edited on this box"
# The box's list as the website gives it, with Christmas on Fridays only, saved back.
edited=$(curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  for (const f of d.filters) if (f.name === "Christmas") f.schedule = [{ from: "12-01", to: "12-31", weekdays: ["fri"], times: [{ start: "17:00", stop: "23:00" }] }];
  process.stdout.write(JSON.stringify({ filters: d.filters, version: d.version }));')
echo "   $(post /api/filters "$edited")"
check "the edited Christmas is saved as the box's, the other GitHub playlists as markers" bash -c "
  node -e '
    const f = JSON.parse(require(\"fs\").readFileSync(\"$VIDEOS/filters.json\")).filters;
    const c = f.find((x) => x.github === \"Christmas\");
    const ok = c && c.folders && c.schedule[0].weekdays[0] === \"fri\" && f.some((x) => x.github === \"Thanksgiving\" && !x.folders);
    process.exit(ok ? 0 : 1);'"
check "the website lists Christmas as edited" bash -c "curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require(\"fs\").readFileSync(0));
  process.exit(d.filters.some((f) => f.name === \"Christmas\" && f.edited === true) ? 0 : 1);'"
echo "== A page the box hosts"
PAGES=http://127.0.0.1:8090
check "the keys an older box kept are gone" test ! -e "$VIDEOS/pages/.keys.json"
made=$(post /api/pages '{"name":"cafe"}')
check "making a page gives its address" grep -qF "\"address\":\"http://$(hostname).local:8090/cafe/\"" <<<"$made"
echo '<!doctype html><html><head><meta name="description" content="Coffees and their grind."></head><body style="margin:0;background:#00ffff"></body></html>' > "$E/cafe.html"
check "a new page has a playlist, first in the list and off" bash -c "curl -fsS $SITE/api/filters | node -e '
  const [f] = JSON.parse(require(\"fs\").readFileSync(0)).filters;
  process.exit(f.name === \"Cafe\" && f.off === true && f.websites[0].url === \"http://$(hostname).local:8090/cafe/\" ? 0 : 1);'"
check "a file is saved to it" bash -c "
  curl -fsS -X PUT --data-binary @'$E/cafe.html' $PAGES/cafe/index.html >/dev/null &&
  curl -fsS $PAGES/cafe/ | cmp -s - '$E/cafe.html' && test \"\$(stat -c %U '$VIDEOS/pages/cafe/index.html')\" = pi"
check "an agent that connects is told what the page is about" grep -qF 'cafe: \"Coffees and their grind.\".' <<<"$(agent initialize '{}')"
check "another site can't change the page, or the box" bash -c "
  code() { curl -s -o /dev/null -w '%{http_code}' \"\$@\"; }
  [ \"\$(code -X PUT -H 'Origin: http://example.com' --data-binary x $PAGES/cafe/index.html)\" = 403 ] &&
  [ \"\$(code -X POST -H 'Origin: http://example.com' -d '{}' $SITE/api/schedule)\" = 403 ] &&
  [ \"\$(code -X POST -H 'Host: evil.example.com' -d '{\"name\":\"cafe\"}' $SITE/api/pages/remove)\" = 403 ] &&
  curl -fsS $PAGES/cafe/ | cmp -s - '$E/cafe.html'"
check "a page can't change the box" bash -c "
  [ \"\$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Origin: http://$(hostname).local:8090' -d '{}' $SITE/api/schedule)\" = 403 ]"
curl -fsS -X PUT --data-binary '{"decaf":{"name":"Colombian","grind":6.5}}' $PAGES/cafe/beans.json >/dev/null
check "an agent reads what is on it" grep -qF 'Colombian' <<<"$(agent tools/call '{"name":"read_page","arguments":{"name":"cafe","file":"beans.json"}}')"
regrind='{"name":"change_page_data","arguments":{"name":"cafe","file":"beans.json","changes":[{"at":["decaf","grind"],"was":6.5,"now":7}]}}'
echo "   $(agent tools/call "$regrind")"
check "an agent changes one number on it" bash -c "
  curl -fsS $PAGES/cafe/beans.json | tr -d ' \n' | grep -qxF '{\"decaf\":{\"name\":\"Colombian\",\"grind\":7}}' && test \"\$(stat -c %U '$VIDEOS/pages/cafe/beans.json')\" = pi"
check "but not one that has changed since" grep -qF 'is 7 now, not 6.5' <<<"$(agent tools/call "$regrind")"
tag="$(curl -fsS -D- -o /dev/null $PAGES/cafe/beans.json | tr -d '\r' | sed -n 's/^etag: //Ip')"
curl -fsS -X PUT --data-binary '{"by":"someone else"}' $PAGES/cafe/beans.json >/dev/null
stale="$(curl -sS -o /dev/null -w '%{http_code}' -X PUT -H "If-Match: $tag" --data-binary '{"by":"an agent"}' $PAGES/cafe/beans.json)"
check "nor is a whole file saved over someone else's" test -n "$tag" -a "$stale" = 412 -a "$(curl -fsS $PAGES/cafe/beans.json)" = '{"by":"someone else"}'
curl -fsS -X DELETE $PAGES/cafe/beans.json >/dev/null
page_url="http://$(hostname).local:8090/cafe/"
with_page=$(curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  d.filters = d.filters.filter((f) => f.name !== "Cafe");
  d.filters.push({ name: "Cafe page", websites: [{ url: process.argv[1], refreshMinutes: 60 }], schedule: [] });
  process.stdout.write(JSON.stringify({ filters: d.filters, version: d.version }));' "$page_url")
echo "   $(post /api/filters "$with_page")"
echo "   $(post /api/show '{"filters":["Cafe page"],"until":"cleared"}')"
check "a playlist shows the page" within 120 logged "Cafe page: showing $page_url"
hosted_shown() { case "$(mpv_get path)" in /run/tvbox/web/*.png) true;; *) false;; esac; }
check "the page is on the TV" within 10 hosted_shown
first_png="$(mpv_get path)"
echo '<!doctype html><html><body style="margin:0;background:#ffff00"></body></html>' |
  curl -fsS -X PUT --data-binary @- $PAGES/cafe/index.html >/dev/null
export first_png
check "a save shows on the TV within a minute, not at its refresh" within 60 bash -c '
  p="$(mpv_get path)"; case "$p" in /run/tvbox/web/*.png) [ "$p" != "$first_png" ];; *) false;; esac' ||
  { echo "   TV shows: $(mpv_get path) (was $first_png)"; tail -6 "$LOG" | sed 's/^/   /'; ls /run/tvbox/web | sed 's/^/   /'; }
without_page=$(curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  process.stdout.write(JSON.stringify({ filters: d.filters.filter((f) => f.name !== "Cafe page"), version: d.version }));')
echo "   $(post /api/filters "$without_page")"
echo "   $(post /api/pages/remove '{"name":"cafe"}')"
check "removing the page takes it away" bash -c "! test -e '$VIDEOS/pages/cafe' && [ \"\$(curl -fsS $SITE/api/pages)\" = '[]' ]"
# "$page_file" as the page has it now, and the page's newest version.
export page_file=$VIDEOS/pages/cafe/index.html
newest() { curl -fsS "$SITE/api/pages/versions?name=cafe" | node -e 'process.stdout.write((JSON.parse(require("fs").readFileSync(0))[0] || {}).version || "")'; }
echo "   $(post /api/pages/restore "{\"name\":\"cafe\",\"version\":\"$(newest)\"}")"
check "a removed page is brought back as it was" bash -c "grep -q ffff00 '$page_file' && test \"\$(stat -c %U '$page_file')\" = pi"
# An older version, made by hand as the box's user: the first color again.
sudo -u pi mkdir -p "$VIDEOS/pages/.versions/cafe/2026-01-01-09-00-00"
sudo -u pi cp "$E/cafe.html" "$VIDEOS/pages/.versions/cafe/2026-01-01-09-00-00/index.html"
echo "   $(post /api/pages/restore '{"name":"cafe","version":"2026-01-01-09-00-00"}')"
check "a page is put back to an earlier version, and that can be undone" bash -c "
  curl -fsS $PAGES/cafe/ | cmp -s - '$E/cafe.html' && grep -q ffff00 '$VIDEOS/pages/.versions/cafe/$(newest)/index.html'"
echo "   $(post /api/pages/remove '{"name":"cafe"}')"
echo "   $(post /api/schedule '{}')"

echo "== The espresso sign as a page"
SIGN=$PAGES/harbor
post /api/pages '{"name":"harbor","hideAddressCode":true}' >/dev/null
node "$REPO/scheduler/page-copy.js" put "$REPO/pages/espresso-station" $SIGN/ | sed 's/^/   /'
check "the sign's files are on the page, byte for byte" bash -c "
  for f in index.html qr.js store.js; do curl -fsS $SIGN/\$f | cmp -s - '$REPO/pages/espresso-station/'\$f || exit 1; done"
check "a new sign has no coffees of anyone's" bash -c "
  list=\$(curl -fsS $SIGN/.files) && grep -q index.html <<<\"\$list\" && ! grep -qE 'beans.json|cafe.json|photos/' <<<\"\$list\""
sign_url="http://$(hostname).local:8090/harbor/"
echo "   $(post /api/schedule '{}')"
sleep 3
before_sign=$(cat "$VIDEOS/status")
check "a new page's playlist leaves the TV as it was" bash -c "test -n '$before_sign' && [[ '$before_sign' != Harbor* ]] && grep -qF 'Pages: made the playlist Harbor for harbor, off.' '$LOG'"
echo "   $(post /api/github-filters '{"name":"Harbor","on":true}')"
check "a playlist shows the sign" within 120 logged "Harbor: showing $sign_url"
check "the sign is on the TV" within 10 hosted_shown
check "it is on by its schedule, not picked" bash -c "test ! -e '$VIDEOS/override.json' && grep -q '^Harbor (scheduled' '$VIDEOS/status'"
# A video with sound at its top, 12 seconds: made by the box, with what setup
# installed, and then shown whole at each turn.
ffmpeg -loglevel error -f lavfi -i "color=c=orange:s=320x240:d=12:r=24" -f lavfi -i sine=d=12 -shortest -pix_fmt yuv420p "$E/top.mp4"
film="$(upload "$E/top.mp4" Top.mp4 | grep -o '[0-9]*-top.mp4' | head -1)"
echo "   $(agent tools/call "{\"name\":\"put_video\",\"arguments\":{\"name\":\"harbor\",\"file\":\"photos/cafe-1.mp4\",\"video\":\"photos/$film\"}}" | cut -c1-200)"
check "an agent puts a video on the sign, without its sound" test "$(ffprobe -v error -show_entries stream=codec_name,width,height -of csv=p=0 "$VIDEOS/pages/harbor/photos/cafe-1.mp4")" = h264,320,240
# With a photo beside it, as a page alone stays up.
beside="$(upload "$E/red.jpg" Beside.jpg | grep -o '[0-9]*-beside.jpg' | head -1)"
post /api/filters/items "{\"name\":\"Harbor\",\"add\":[\"photos/$beside\"]}" | sed 's/^/   /'; echo
echo '{"picture":"cafe-1.mp4"}' | curl -fsS -X PUT --data-binary @- $SIGN/cafe.json >/dev/null
whole_turn() { hosted_shown && node -e 'process.exit(Number(process.argv[1]) > 12 && Number(process.argv[1]) < 14 ? 0 : 1)' "$(mpv_get image-display-duration)"; }
check "its turn on the TV is as long as the video" within 120 whole_turn; echo "   a turn takes $(mpv_get image-display-duration) s"
curl -fsS -X DELETE $SIGN/cafe.json >/dev/null; curl -fsS -X DELETE $SIGN/photos/cafe-1.mp4 >/dev/null
for name in "$film" "$beside"; do curl -sS -o /dev/null -X POST -d "{\"name\":\"$name\"}" "$SITE/api/uploads/remove"; done
switched_off() { node -e '
  const f = JSON.parse(require("fs").readFileSync(process.argv[1])).filters.filter((x) => ["Rehearsal", "Harbor"].includes(x.name) && x.off);
  process.exit(f.length === 1 && f[0].name === process.argv[2] ? 0 : 1);' "$VIDEOS/filters.json" "$1"; }
check "only one plays all the time: the other is turned off" switched_off Rehearsal
echo "   $(post /api/github-filters '{"name":"Rehearsal","on":true}')"
check "and turning that on again turns the sign off" switched_off Harbor
export before_sign VIDEOS
check "the TV goes back to what it was" within 15 bash -c '[ "$(cat "$VIDEOS/status")" = "$before_sign" ]'
check "copying the page takes all of it" bash -c "
  node '$REPO/scheduler/page-copy.js' save $SIGN/ '$E/sign-backup' && diff -r '$E/sign-backup' '$REPO/pages/espresso-station'"
without_sign=$(curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  process.stdout.write(JSON.stringify({ filters: d.filters.filter((f) => f.name !== "Harbor"), version: d.version }));')
echo "   $(post /api/filters "$without_sign")"
echo "   $(post /api/pages/remove '{"name":"harbor"}')"
check "removing the sign's page takes it away" bash -c "! test -e '$VIDEOS/pages/harbor'"
# The same, by an agent, from the design on the box and an upload that says
# where it was taken.
node -e '
  // A GPS place in the Exif: 40 degrees north.
  const fs = require("fs");
  const jpg = fs.readFileSync(process.argv[1]);
  const tiff = Buffer.from([0x4d,0x4d,0,0x2a, 0,0,0,8, 0,1, 0x88,0x25, 0,4, 0,0,0,1, 0,0,0,26, 0,0,0,0,
    0,2, 0,1, 0,2, 0,0,0,2, 0x4e,0,0,0, 0,2, 0,5, 0,0,0,3, 0,0,0,56, 0,0,0,0, 0,0,0,40,0,0,0,1, 0,0,0,0,0,0,0,1, 0,0,0,0,0,0,0,1]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "binary"), tiff]);
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  fs.writeFileSync(process.argv[2], Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]));
' "$E/red.jpg" "$E/placed.jpg"
placed="$(upload "$E/placed.jpg" Placed.jpg | grep -o '[0-9]*-placed.jpg' | head -1)"
check "an agent makes a sign from the design" bash -c "agent tools/call '{\"name\":\"make_page\",\"arguments\":{\"name\":\"dock\",\"design\":\"espresso-station\"}}' | grep -qF 'Made the page dock.' && cmp '$VIDEOS/pages/dock/index.html' '$REPO/pages/espresso-station/index.html'"
echo "   $(agent tools/call "{\"name\":\"put_picture\",\"arguments\":{\"name\":\"dock\",\"file\":\"photos/decaf-1.jpg\",\"picture\":\"$placed\"}}")"
check "a photo goes on it without its place" bash -c "
  grep -qF 'Exif' '$VIDEOS/photos/$placed' && test -s '$VIDEOS/pages/dock/photos/decaf-1.jpg' && ! grep -qF 'Exif' '$VIDEOS/pages/dock/photos/decaf-1.jpg'"
check "at its own size" test "$(ffprobe -v error -show_entries stream=width,height -of csv=p=0 "$VIDEOS/pages/dock/photos/decaf-1.jpg")" = 96,160
agent tools/call '{"name":"change_page_data","arguments":{"name":"dock","file":"beans.json","changes":[{"at":["decaf","photo"],"was":"","now":"decaf-1.jpg"},{"at":["decaf","name"],"was":"","now":"Red"}]}}' | cut -c1-200 | sed 's/^/   /'; echo
dock_status="$(cat "$VIDEOS/status")"; ls -A /run/tvbox/web > "$E/web-before" 2>/dev/null
curl -sS "$SITE/api/pages/look?name=dock" -o "$E/dock.jpg"
check "the page is pictured without the TV" test "$(ffprobe -v error -show_entries stream=width,height -of csv=p=0 "$E/dock.jpg")" = 900,1600 -a "$(cat "$VIDEOS/status")" = "$dock_status"
check "with the photo on it" bash -c "ffmpeg -nostdin -loglevel error -i '$E/dock.jpg' -f rawvideo -pix_fmt rgb24 - | node -e '
  const b = require(\"fs\").readFileSync(0); let red = 0;
  for (let i = 0; i < b.length; i += 3) if (b[i] > 200 && b[i + 1] < 40 && b[i + 2] < 40) red++;
  console.log(\"   red pixels: \" + red); process.exit(red > 2000 ? 0 : 1);'"
check "and nothing is left of it" bash -c "! ls /tmp/tvbox-small-* 2>/dev/null && ls -A /run/tvbox/web 2>/dev/null | diff - '$E/web-before'"
echo "   $(post /api/pages/remove '{"name":"dock"}')"
curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  process.stdout.write(JSON.stringify({ filters: d.filters.filter((f) => f.name !== "Dock"), version: d.version }));' > "$E/without-dock"
echo "   $(post /api/filters "$(cat "$E/without-dock")")"
curl -sS -o /dev/null -X POST -d "{\"name\":\"$placed\"}" "$SITE/api/uploads/remove"
echo "   $(post /api/schedule '{}')"

echo "== A website playlist"
export -f post
check "setup installs Chromium, for website playlists" bash -c "command -v chromium >/dev/null && test -f /opt/tvbox/webshot.js"
# A page served inside the container: magenta (a colour nothing before uses), with a word on it.
mkdir -p "$E/site"
cat > "$E/site/index.html" <<'HTML'
<!doctype html><html><body style="margin:0;background:#ff00ff;color:#fff;font:200px sans-serif">Weather
<div id="moves" style="position:absolute;top:900px;width:100px;height:100px;background:#fff"></div>
<script>
requestAnimationFrame(function move(t) { document.getElementById('moves').style.left = t / 5 % 900 + 'px'; requestAnimationFrame(move); });
// What a phone's browser can't do from another page, a page on the TV can't either.
fetch('http://localhost:8080/api/show', { method: 'POST', mode: 'no-cors', body: '{"target":"black","until":"cleared"}' });
</script></body></html>
HTML
rm -f "$E/frames"/*.ppm # only frames from here on
(cd "$E/site" && exec python3 -m http.server 8099 --bind 127.0.0.1 >/dev/null 2>&1) &
pageserver=$!
within 10 curl -fsS -o /dev/null http://127.0.0.1:8099/
with_weather=$(curl -fsS $SITE/api/filters | node -e '
  const d = JSON.parse(require("fs").readFileSync(0));
  // The old single website (saved as a list of one); no days and times: played when picked.
  d.filters.push({ name: "Weather", website: { url: "http://127.0.0.1:8099/", refreshMinutes: 1 }, schedule: [] });
  process.stdout.write(JSON.stringify({ filters: d.filters, version: d.version }));')
echo "   $(post /api/filters "$with_weather")"
check "the website saves the website playlist, with no days and times" bash -c "grep -qF '\"url\": \"http://127.0.0.1:8099/\"' '$VIDEOS/filters.json' && node -e 'process.exit(JSON.parse(require(\"fs\").readFileSync(\"$VIDEOS/filters.json\")).filters.find((f) => f.name === \"Weather\").schedule.length === 0 ? 0 : 1)'"
check "the old single website is saved as a list of one" bash -c "node -e 'const w = JSON.parse(require(\"fs\").readFileSync(\"$VIDEOS/filters.json\")).filters.find((f) => f.name === \"Weather\"); process.exit(w.websites && w.websites.length === 1 && w.website === undefined ? 0 : 1)'"
echo "   $(post /api/show '{"filters":["Weather"],"until":"cleared"}')"
check "the box shows the page, logged" within 120 logged "Weather: showing http://127.0.0.1:8099/"
on_page() { case "$(mpv_get path)" in /run/tvbox/web/*.png) true;; *) false;; esac; }
export -f on_page
within 10 on_page
page_png="$(mpv_get path)"
echo "   on screen: $page_png"
check "mpv holds the page's picture from /run/tvbox/web" \
  bash -c "case '$page_png' in /run/tvbox/web/*.png) [ \"\$(mpv_get playlist-count)\" = 1 ];; *) false;; esac"
check "the picture is the portrait TV's size, 1080 x 1920" \
  test "$(ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 "$page_png")" = "1080,1920"
check "the page runs in a Chromium of its own, not headless" bash -c "grep 'chromium .*--remote-debugging-pipe' $E/calls | grep -qv -- --headless"
check "the TV shows the page (magenta frames)" within 10 bash -c "[ -n \"\$(frames_like 255 0 255)\" ]"
check "and it moves" within 10 moving
check "a page on the TV can't change the box" bash -c '[ "$(status)" = "Weather (override until cleared)" ]'
exits="$(grep -c 'Exiting so the box restarts' "$LOG")"
pages_running() { pgrep -u pi -f -- '--remote-debugging-pipe' | wc -l; }
pkill -KILL -u pi -f -- '--remote-debugging-pipe'
check "its browser stopped, warned" within 10 bash -c "
  logged 'WARNING: The page http://127.0.0.1:8099/ stopped (its browser stopped, signal SIGKILL); showing its last picture.'"
rm -f "$E/frames"/*.ppm
sleep 2
check "and the page's picture is there, or the page again" test -n "$(frames_like 255 0 255)"
check "the page runs again within a minute and a half" within 90 moving
check "a minute on, the page is loaded again and the old picture deleted" \
  within 100 bash -c "[ \"\$(mpv_get path)\" != '$page_png' ] && [ ! -e '$page_png' ] && [ \"\$(ls /run/tvbox/web | wc -l)\" = 1 ]"
# A site that won't let the box in (here a page the server doesn't have: 404) gets a note.
weather_at() { # url -> the playlists with Weather's address changed, saved
  post /api/filters "$(curl -fsS $SITE/api/filters | node -e '
    const d = JSON.parse(require("fs").readFileSync(0));
    for (const f of d.filters) if (f.name === "Weather") f.websites = process.argv.slice(1).map((url) => ({ url, refreshMinutes: 1 }));
    process.stdout.write(JSON.stringify({ filters: d.filters, version: d.version }));' "$@")"
}
before_note="$(mpv_get path)"
echo "   $(weather_at http://127.0.0.1:8099/nothing-here)"
check "a site that refuses the box gets a note on the TV, warned" \
  within 60 bash -c "logged \"WARNING: 127.0.0.1:8099 won't let the box show it (it answered 404 File not found); showing a note on the TV instead.\" && [ \"\$(mpv_get path)\" != '$before_note' ]"
note_png="$(mpv_get path)"
check "the note is a picture at the TV's size, not the site's error page" bash -c "
  [ \"\$(ffprobe -v error -select_streams v -show_entries stream=width,height -of csv=p=0 '$note_png')\" = 1080,1920 ] &&
  [ \"\$(ffmpeg -loglevel error -i '$note_png' -vf scale=1:1 -f rawvideo -pix_fmt gray - | od -An -tu1 | xargs)\" -lt 80 ]" # dark, not a white error page
echo "   $(weather_at http://127.0.0.1:8099/)"
within 60 bash -c "[ \"\$(mpv_get path)\" != '$note_png' ] && on_page"
# A page under a cookie notice: yellow, lime once declined, red once allowed.
cat > "$E/site/cookies.html" <<'HTML'
<!doctype html><html><body style="margin:0;background:#ffff00;font:60px sans-serif">News
<div id="notice" style="position:fixed;inset:20% 0;background:#fff">We use cookies.
<button onclick="done('#ff0000')">Allow all</button><button onclick="done('#00ff00')">Deny</button></div>
<script>function done(colour) { document.body.style.background = colour; document.getElementById('notice').remove(); }</script></body></html>
HTML
echo "   $(weather_at http://127.0.0.1:8099/cookies.html)"
colour_of() { ffmpeg -loglevel error -i "$(mpv_get path)" -vf crop=100:100:900:1700 -frames:v 1 -f rawvideo -pix_fmt rgb24 - | od -An -tu1 -N3 | xargs; }
export -f colour_of
check "a cookie notice is declined before the picture is taken" within 60 bash -c '[ "$(colour_of)" = "0 255 0" ]'
echo "   $(weather_at http://127.0.0.1:8099/)"
within 60 bash -c '[ "$(colour_of)" = "255 0 255" ]'
kept_png="$(mpv_get path)"
kill $pageserver 2>/dev/null
check "a page that can't be loaded keeps the last picture, warned" \
  within 100 bash -c "logged \"WARNING: Couldn't load http://127.0.0.1:8099/ for Weather\" && [ \"\$(mpv_get playlist-count)\" = 1 ] && [ \"\$(mpv_get path)\" = '$kept_png' ] && [ -e '$kept_png' ]"
# Websites taking turns with items: Weather (a magenta and a cyan page)
# played with Rehearsal (orange and purple clips).
cat > "$E/site/cyan.html" <<'HTML'
<!doctype html><html><body style="margin:0;background:#00ffff;color:#000;font:200px sans-serif">News</body></html>
HTML
(cd "$E/site" && exec python3 -m http.server 8099 --bind 127.0.0.1 >/dev/null 2>&1) &
pageserver=$!
within 10 curl -fsS -o /dev/null http://127.0.0.1:8099/cyan.html
echo "   $(weather_at http://127.0.0.1:8099/ http://127.0.0.1:8099/cyan.html)"
rm -f "$E/frames"/*.ppm # only frames from here on
echo "   $(post /api/show '{"filters":["Weather","Rehearsal"],"until":"cleared"}')"
check "Play plays a playlist with websites together with another playlist" \
  within 20 bash -c '[ "$(status)" = "Weather + Rehearsal (override until cleared)" ]'
check "the websites take turns with the items, logged" within 150 bash -c "
  logged 'Weather + Rehearsal: showing http://127.0.0.1:8099/cyan.html' && logged 'Weather + Rehearsal: showing http://127.0.0.1:8099/' &&
  logged 'Weather + Rehearsal: playing a.mp4'"
check "the TV shows both pages and the clips in turn (magenta, cyan and orange frames)" within 90 bash -c "
  [ -n \"\$(frames_like 255 0 255)\" ] && [ -n \"\$(frames_like 0 255 255)\" ] && [ -n \"\$(frames_like 255 165 0)\" ]"
kill $pageserver 2>/dev/null
echo "   $(post /api/schedule '{}')"
check "the box never had to restart for a website" test "$(grep -c 'Exiting so the box restarts' "$LOG")" = "$exits"
check "back to the schedule, no browser runs" within 10 eval '[ "$(pages_running)" = 0 ]'
check "back to the schedule, the page's picture is deleted" within 10 bash -c "[ -z \"\$(ls -A /run/tvbox/web)\" ]"

echo "== A TV that missed being turned on"
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
within 10 bash -c '[ "$(status)" = "black (override until cleared)" ]'
sleep 3 # the ask to turn off
: > "$E/tv-asleep" && chmod 666 "$E/tv-asleep" # the second ask turns it on (fakes/cec-ctl); written by the player as pi
looks_from=$(($(wc -l < "$E/calls") + 1))
echo "   $(post /api/schedule '{}')"
check "a TV that is still off a minute into a show is asked again" \
  within 80 logged "TV: it was still off, so asked it again to turn on and show the box (HDMI-CEC on /dev/cec0)."
check "and is seen on" within 45 logged "TV: it's on now, after being asked 2 times."
check "and told once more to show the box, by the real cec.js" within 5 bash -c "
  tail -n +$looks_from '$E/calls' | grep '^cec-ctl' | tail -2 | tr '\\n' '|' | grep -q -- '--give-device-power-status|cec-ctl -d /dev/cec0 --to 15 --active-source phys-addr=1.0.0.0|'"

echo "== roboPower: the TV follows a device"
check "setup lets the box's user read roboPower's port" bash -c "id -nG pi | tr ' ' '\n' | grep -qx dialout"
check "with roboPower off (as shipped), the log says nothing about it" bash -c "! cat '$LOG'* | grep -qi robopower"
# A pretend roboPower: a pseudo-terminal (a real tty, so the box's own stty and
# cat work on it) under the name and group the Photon's port would have.
cat > "$E/robopower.py" <<'PY'
import grp, os, pty, sys, time
LINK = "/dev/serial/by-id/usb-Particle_Photon_rehearsal-if00"
master, slave = pty.openpty()
os.chown(os.ttyname(slave), 0, grp.getgrnam("dialout").gr_gid)
os.chmod(os.ttyname(slave), 0o660)
os.makedirs(os.path.dirname(LINK), exist_ok=True)
if os.path.lexists(LINK): os.remove(LINK)
os.symlink(os.ttyname(slave), LINK)
while True:
    os.write(master, ('{"power":%s}\r\n' % sys.argv[1]).encode())
    time.sleep(1)
PY
python3 "$E/robopower.py" 1712 & robopower=$!
check "the box reads roboPower's port, found by its name" within 15 bash -c "curl -fsS $SITE/api/power | grep -q '\"power\":1712'"
power_from=$(($(wc -l < "$LOG") + 1))
since() { tail -n +$power_from "$LOG" | grep -cF -- "$1"; } # how many times it was logged since then
asked() { tail -n +$asks_from "$E/calls" | grep -q -- "cec-ctl -d /dev/cec0 --playback .*$1"; } # since asks_from
export power_from
export -f since
asks_from=$(($(wc -l < "$E/calls") + 1))
echo "   $(post /api/power '{"on":true}')"
check "switched on, the TV is turned on for the device" \
  within 10 logged "TV: turned it on, the device is drawing power (1712) (HDMI-CEC on /dev/cec0)."
check "by asking the TV over HDMI-CEC" asked --image-view-on
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
check "a show playing moves to black" within 10 bash -c '[ "$(status)" = "black (override until cleared)" ]'
sleep 3
check "black doesn't turn the TV off while the device draws power" test "$(since 'TV: turned it off')" -eq 0
kill $robopower; wait $robopower 2>/dev/null
rm -f /dev/serial/by-id/usb-Particle_Photon_rehearsal-if00 # as udev does
asks_from=$(($(wc -l < "$E/calls") + 1))
check "unplugged, the box says the port is gone" within 10 bash -c "[ \"\$(since 'roboPower: no USB port (')\" = 1 ]"
check "and after 10 seconds that it leaves the TV as it is" \
  within 20 bash -c "[ \"\$(since 'WARNING: No reading from roboPower for 10 seconds: leaving the TV as it is.')\" = 1 ]"
sleep 12
check "each once, with the player still running and the TV not turned off" bash -c "
  kill -0 $player && [ \"\$(since 'roboPower: no USB port (')\" = 1 ] && [ \"\$(since 'No reading from roboPower')\" = 1 ] && [ \"\$(since 'TV: turned it off')\" = 0 ]"
python3 "$E/robopower.py" 15 & robopower=$!
check "plugged back in, it is read again" within 15 logged "roboPower: reading again."
check "and 5 seconds of a device that's off turn the TV off" \
  within 20 logged "TV: turned it off, the device stopped drawing power (HDMI-CEC on /dev/cec0)."
check "by asking the TV to go to standby" asked --standby
kill -STOP $robopower # still plugged in, but silent
check "a port that goes silent is let go, to look for roboPower again" \
  within 75 logged "roboPower: no USB port (/dev/serial/by-id/usb-Particle_Photon_rehearsal-if00 sends no readings)."
kill -CONT $robopower
check "and read again once it isn't" within 15 bash -c "curl -fsS $SITE/api/power | grep -q '\"power\":15'"
echo "   $(post /api/power '{"on":false}')"
kill $robopower; wait $robopower 2>/dev/null
echo "   $(post /api/schedule '{}')"

echo "== roboPower: a monitor without HDMI-CEC sleeps and wakes"
signal_is() { [ "$(screen signal)" = "$1" ]; }
export -f signal_is
touch "$E/no-cec" # the screen stops answering (fakes/cec-ctl)
power_from=$(($(wc -l < "$LOG") + 1))
python3 "$E/robopower.py" 15 & robopower=$!
check "roboPower is read" within 15 bash -c "curl -fsS $SITE/api/power | grep -q '\"power\":15'"
check "a show is playing" within 10 moving
showing="$(status)"
echo "   $(post /api/power '{"on":true}')"
off_count() { since 'TV: turned its picture signal off, the device stopped drawing power.'; }
on_count() { since 'TV: turned its picture signal back on.'; }
export -f off_count on_count
check "with the device off, the picture signal is turned off" within 20 bash -c '[ "$(off_count)" = 1 ]'
check "and sway says so" signal_is off
check "nothing is drawn" bash -c '! moving'
check "the website still says what is scheduled" test "$(status)" = "$showing"
kill $robopower; wait $robopower 2>/dev/null
python3 "$E/robopower.py" 1712 & robopower=$!
check "with the device on, the signal is back" within 20 bash -c '[ "$(on_count)" = 1 ] && signal_is on'
check "and the show is drawn again" within 10 moving
echo "   $(post /api/show '{"target":"black","until":"cleared"}')"
kill $robopower; wait $robopower 2>/dev/null
python3 "$E/robopower.py" 15 & robopower=$!
check "black, 5 seconds of a device that's off turn the signal off too" within 30 bash -c '[ "$(off_count)" = 2 ]'
echo "   $(post /api/schedule '{}')"
screen tell 'output * power on'
check "a signal that comes back by itself is used" within 10 logged "WARNING: Couldn't keep the picture signal off."
check "the show is drawn" within 10 moving
check "the player never restarted" kill -0 $player
echo "   $(post /api/power '{"on":false}')"
kill $robopower; wait $robopower 2>/dev/null
rm -f "$E/no-cec"

echo "== The TV drops off the HDMI port, and comes back"
tv_name() { swaymsg -s /run/tvbox/screen/sway-ipc* -t get_outputs -r | node -p 'JSON.parse(require("fs").readFileSync(0))[0].name'; }
screen tell "output $(tv_name) unplug"
sleep 3
check "with no TV, the player goes on" kill -0 $player
screen tell create_output
check "back, the show is drawn again" within 10 moving
check "turned as before" turned_to 270

echo "== mpv stops"
ended() { # a player's pid: it is gone within 30 seconds
  for i in $(seq 1 60); do kill -0 "$1" 2>/dev/null || return 0; sleep 0.5; done; return 1
}
start_player() { sudo -u pi -H env PATH="/opt/e2e-fakes:/usr/bin:/bin" node /opt/tvbox/player.js >> "$LOG" 2>&1 & player=$!; }
pkill -u pi -x mpv
check "the player exits with code 1, so systemd would restart it" ended $player
wait "$player"; code=$?
check "exit code is 1" test "$code" -eq 1
check "it logs why" logged "ERROR: mpv stopped"
check "and sway is gone with it" within 5 bash -c '[ "$(running)" = 0 ]'

echo "== Started with no TV there"
touch "$E/no-tv"
start_player
check "it says so" within 30 logged "WARNING: There is no TV on the HDMI port. Nothing plays until there is."
check "and the website answers" within 20 bash -c '[ -n "$(status)" ]'
rm -f "$E/no-tv"
skipped=$(grep -c 'ERROR: Skipping' "$LOG")
screen tell create_output
check "with a TV there, the show is drawn" within 15 moving
check "the right way up" turned_to 270
check "and nothing was skipped for it" test "$(grep -c 'ERROR: Skipping' "$LOG")" -eq "$skipped"

echo "== sway stops"
pkill -u pi -x sway
check "the player exits" ended $player
wait "$player"; check "with code 1" test $? -eq 1
check "it logs why" logged "ERROR: The screen stopped ("
check "and mpv is gone with it" within 5 bash -c '[ "$(running)" = 0 ]'

echo "== The player is killed"
# A chat set up when it still had a PIN. Nothing is asked of Anthropic, and its address is this computer anyway.
sudo -u pi bash -c "umask 077; echo '{\"provider\":\"anthropic\",\"model\":\"claude-opus-5-6\",\"key\":\"made-up-key\",\"limit\":2,\"pin\":{\"salt\":\"00\",\"hash\":\"00\"},\"passes\":[\"$phone\"]}' > '$VIDEOS/chat.json'"
start_player
check "it plays again" within 30 moving
check "a chat.json with a PIN loses it at start, and keeps its key" within 10 bash -c "grep -q made-up-key '$VIDEOS/chat.json' && ! grep -q 'passes\|salt' '$VIDEOS/chat.json' && [ \"\$(stat -c %a '$VIDEOS/chat.json')\" = 600 ]"
other=$(printf 'cd%.0s' {1..32}) # a phone that was never there
check "the chat can be used without a PIN" bash -c "curl -fsS -H 'X-Chat-Pass: $other' '$SITE/api/chat/talk' | grep -q '\"suggestions\":\[\"'"
check "a photo is read only for a form that is open" bash -c "curl -sS -X POST -d '{\"id\":\"x\",\"part\":\"f4\",\"name\":\"chat-0\"}' -H 'X-Chat-Pass: $other' '$SITE/api/chat/form/read' | grep -qF 'That form is closed.'"
pkill -9 -u pi -f '^node /opt/tvbox/player.js'
check "sway and mpv are gone with it" within 5 bash -c '[ "$(running)" = 0 ]'

echo
echo "== The log"
sed 's/^/   /' "$LOG" | tail -40
echo
echo "$passed passed, $failed failed"
[ "$failed" -eq 0 ]
