"""python -m hoops [refresh|build]

refresh  check for new source files, rebuild only when something changed
build    rebuild from files already on disk
"""

import sys

from . import sources, store

cmd = sys.argv[1] if len(sys.argv) > 1 else "refresh"
if cmd == "refresh":
    changed = sources.refresh()
    print("changed:", ", ".join(changed) or "nothing")
    if changed or not store.DB.exists():
        store.build()
elif cmd == "build":
    store.build()
else:
    sys.exit(__doc__)
