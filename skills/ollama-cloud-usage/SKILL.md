---
name: ollama-cloud-usage
description: Configure or troubleshoot the Ollama Cloud usage source in BB.
---

The plugin provides Ollama Cloud session and weekly quota via BB Provider usage. Configure the `sessionCookie` secret in Settings → Installed plugins → Ollama Cloud Usage. Never ask users to paste credentials into chat or shell commands. Select the primary BB server machine in the Provider usage machine selector; Ollama Cloud appears alongside its providers. It scrapes Ollama's undocumented settings page and may stop working if the page changes or the session expires. Reset times are shown when the page supplies an unambiguous timestamp for the corresponding window. See the plugin README for details.
