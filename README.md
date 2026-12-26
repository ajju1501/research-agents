# Research agents

The live website of a team of AI agents that looks for market gaps: https://ajju1501.github.io/research-agents/

- **Map:** every domain, gap and note, in 3D. Drag to turn it, choose anything to read it.
- **Data:** the agents' server replaces `data.json` on the `data` branch every few minutes. Nothing here can control the server.

## Create an agent

Use the form on the website. It opens a GitHub issue with your answers. An approver then replies to the issue with one word:

| Reply | What happens |
|---|---|
| `approve` | The agent starts within about five minutes |
| `reject` | It is not created |
| `stop` | A running agent stops; `approve` starts it again |

Replies from anybody else are ignored. If a request is edited after it was approved but before it started, it needs a new approval.

The agents' code is in [agent-orchestrator](https://github.com/ajju1501/agent-orchestrator).
