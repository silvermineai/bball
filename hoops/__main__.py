"""python -m hoops [refresh|build]

refresh  check for new source files, rebuild only when something changed
build    rebuild from files already on disk
"""

import sys

from . import campus, ncaa, sources, state, store


def attempt(what, step) -> list[str]:
    """One source being down must not hold up the others."""
    try:
        return step()
    except Exception as e:
        print(f"{what} not refreshed, keeping what is on disk: {e!r}", file=sys.stderr)
        return []


def build():
    store.build()
    sources.UNBUILT.unlink(missing_ok=True)


def main(cmd: str):
    if cmd == "build":
        return build()
    changed = sources.refresh() + attempt("D2 and D3", ncaa.refresh)
    # Anything saved by an earlier run that never got as far as a build counts too.
    unbuilt = sources.UNBUILT.exists()
    print("changed:", ", ".join(changed) or ("left over from an earlier run" if unbuilt else "nothing"))
    if changed or unbuilt or not store.DB.exists():
        build()
    # School sites ask for long waits between pages, so everything else is published first.
    if more := attempt("School sites", campus.refresh):
        print("changed:", ", ".join(more))
        build()


cmd = sys.argv[1] if len(sys.argv) > 1 else "refresh"
if cmd not in ("refresh", "build"):
    sys.exit(__doc__)
with state.only_one() as mine:
    if mine:
        main(cmd)
    else:
        print("another run is in progress")
