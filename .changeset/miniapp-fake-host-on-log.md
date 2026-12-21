---
"@skkuverse/miniapp": minor
---

The fake host in `@skkuverse/miniapp/testing` has `onLog`, which calls back with each entry as it joins `log`, in either direction. An event the host held until `app.ready` comes when the host delivers it. A callback that throws stops neither delivery nor the other callbacks, and its error is thrown again from a microtask. Before, only `onMessage` existed, and it reports page messages alone, so a tool that showed the host's events had to poll `log`.
