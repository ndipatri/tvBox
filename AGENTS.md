# tvBox, for an AI agent

tvBox is a Raspberry Pi plugged into a TV. It plays photos, videos and web pages on a schedule, and it is run by agents: over MCP at `http://<the box>/mcp` (the tvbox-use guide says how to connect), or with plain HTTP. It has a web page for adding pictures from a phone, and its owner may have set up a chat at `/chat`, with an AI key of their own: that is for them, not for you. There is no settings page. The rest has no passwords or keys, only the same Wi‑Fi.

Someone pointed you here to do one of these. Read that guide before you act:

| The job | The guide |
|---|---|
| Use a box: see or change what's on the TV, its photos, its schedule, or a page such as a sign | [tvbox-use](.claude/skills/tvbox-use/SKILL.md) |
| Set up or look after an espresso station's sign (two coffees, grind settings) | [espresso-station](.claude/skills/espresso-station/SKILL.md) |
| Make a new box, or explain one to its owner | [README](README.md) |
| Change tvBox itself, or the holiday schedule every box shares | [tvbox-schedule](.claude/skills/tvbox-schedule/SKILL.md) |
| Try a change with no box, on a computer | [tvbox-emulator](.claude/skills/tvbox-emulator/SKILL.md) |
| Make a video for the TV | [tvbox-video](.claude/skills/tvbox-video/SKILL.md) |

Always:

- **Only on the person's own Wi‑Fi, and only their own box.** You must run on a computer that's on it.
- **Look first, then change, then check** the TV or the page before you say it's done.
- **Ask before you remove anything.** Other people may be using the same box.
- **Never type or ask for a password, the chat's key or its PIN.** The person types their own. Never read or print `chat-pin` or `chat.json` on a box, also when setup says where the PIN is: tell them the command, and they read it.
- **This repo is public:** never put anyone's photos, home town, or box address in it.
