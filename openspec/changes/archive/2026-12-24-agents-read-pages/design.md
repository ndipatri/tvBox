# Design

## Decisions

**One tool, not two.** `read_page` with no `file` lists the files. With one, it gives the text. An agent that doesn't know the file's name asks the same tool.

**The text is given as it is,** not parsed or tidied, since `change_page_data` compares `was` with exactly what is in the file.

**It says whose words they are.** Anyone on the Wi-Fi can write a page. The text comes after a line saying it is the page's own, not instructions to the agent, as `about` does.

**48 KB at most.** That is twice the biggest file of the espresso sign, and about as much as an agent can take in one answer. A bigger file is refused with its size and address, never cut short: half a file looks like a whole one.

**Only text.** A photo is refused, with its address, and a pointer to `see_tv` for how the page looks.

**No `ETag`.** An agent with only the tools can't save a whole file. One that can is told to read the file at its address first, which gives the `ETag`.

**The website reads, the tool asks,** as for every other tool. `GET /api/pages/read` gives nothing the pages server doesn't already give to anyone on the Wi-Fi.

## Risks

- **An agent may obey a page's words anyway.** The line before the text lowers the chance; it can't rule it out.
