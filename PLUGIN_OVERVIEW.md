Shows the Ollama Cloud session and weekly quota next to your other providers. The row is titled with the email on your Ollama settings page when that page includes one.

## What you get

- One Provider usage row for the Ollama Cloud account on the BB server machine.
- Session and weekly percents, and a reset time when Ollama reports one timestamp for that window.
- The Ollama mark on that row. The icon is from [Simple Icons](https://simpleicons.org/) (CC0-1.0).

## What you need

In the plugin settings, paste the `__Secure-session` cookie from your own signed-in Ollama browser session. BB stores it as a secret. The plugin sends it only to `https://ollama.com/settings`, does not follow redirects, and does not log it. Replace it when the session expires.

The settings page is undocumented. A page change, an expired session, or a network failure shows as unavailable, not as zero. This plugin does not track local Ollama models.

Results stay in memory for five minutes. In Provider usage, select the primary machine and refresh.

## Source

[bb-plugin-ollama-cloud-usage](https://github.com/robertsinke/bb-plugin-ollama-cloud-usage)
