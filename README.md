# Ollama Cloud

A BB usage source for Ollama Cloud's subscription plan, session and weekly quota. It uses the undocumented HTML of `https://ollama.com/settings`; page changes can make it unavailable. Reset times are shown when Ollama supplies an unambiguous timestamp for the corresponding quota window. It does not track local Ollama models or provide account-wide token totals.

In BB Settings → Installed plugins → Ollama Cloud, enter the `__Secure-session` cookie value from your own signed-in Ollama browser session into the secret field. This is a sensitive account credential; never paste it into chat or a terminal command. BB stores secret settings separately in a restricted file. The plugin sends it only to `https://ollama.com/settings`, does not follow redirects, and never logs it. Replace it if it expires; clear the setting to remove it.

The Ollama icon is from [Simple Icons](https://simpleicons.org/) (CC0-1.0).

In Provider usage, select the primary BB server machine and refresh. The row title is the email under the account name on the Ollama settings page when that page includes one. Ollama Cloud appears alongside its other providers. Quotas are cached in memory for five minutes. Invalid pages and authentication or network failures are reported as unavailable, not zero usage.
