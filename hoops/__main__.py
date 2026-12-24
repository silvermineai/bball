"""python -m hoops [refresh|build]

refresh  check for new source files, rebuild only when something changed
build    rebuild from files already on disk
"""

import sys

from . import ncaa, sources, store

cmd = sys.argv[1] if len(sys.argv) > 1 else "refresh"
if cmd == "refresh":
    changed = sources.refresh()
    try:
        changed += ncaa.refresh()
    except Exception as e:  # Division I must not wait on NCAA.com
        print(f"D2 and D3 not refreshed, keeping what is on disk: {e!r}", file=sys.stderr)
    print("changed:", ", ".join(changed) or "nothing")
    if changed or not store.DB.exists():
        store.build()
elif cmd == "build":
    store.build()
else:
    sys.exit(__doc__)
