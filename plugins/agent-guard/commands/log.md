---
description: Show what Agent Guard blocked, asked about or allowed recently on this computer.
---

Run this command and show the user its output as it is, without changing it:

```
npx -y agentverify@2.5.0 log
```

If it prints nothing, tell the user Agent Guard hasn't checked anything yet, and that it starts working on the next tool call in a new session.
