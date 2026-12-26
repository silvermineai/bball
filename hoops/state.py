"""Small bits of state kept between runs: one run at a time, unbuilt data, and
work on finished seasons that never needs doing twice."""

from __future__ import annotations

import contextlib
import fcntl
import hashlib
import inspect
import os
import pickle
import sys
from pathlib import Path

import numpy
import polars
import sklearn

from . import sources

HOME = sources.HOME
MODELS = HOME / "models"


@contextlib.contextmanager
def only_one():
    """Yields False when another run holds the lock. The system frees it if that run dies."""
    HOME.mkdir(parents=True, exist_ok=True)
    with (HOME / "refresh.lock").open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        yield True


def once(name: str, files: list[Path], code: list, make):
    """make(), remembered on disk until an input file, the code or a library changes.

    Only for work that reads finished seasons. `files` must list everything make() reads.
    """
    h = hashlib.sha256(repr((sys.version, numpy.__version__, polars.__version__, sklearn.__version__)).encode())
    for m in code:
        h.update(Path(inspect.getfile(m)).read_bytes())
    for f in files:
        h.update(f.name.encode())
        with f.open("rb") as b:
            h.update(hashlib.file_digest(b, "sha256").digest())
    key, path = h.hexdigest(), MODELS / f"{name}.pickle"
    try:
        with path.open("rb") as f:
            if pickle.load(f) == key:
                return pickle.load(f)
    except (OSError, EOFError, pickle.UnpicklingError, AttributeError, ImportError):
        pass  # missing or half-written, so make it again
    value = make()
    MODELS.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(f".{os.getpid()}")
    with tmp.open("wb") as f:
        pickle.dump(key, f)
        pickle.dump(value, f)
    tmp.replace(path)
    return value
