"""Hoops: a compact college-basketball data store and its models."""

import os

import numpy as np

# Be a good neighbour on a shared machine.
for _k in ("VECLIB_MAXIMUM_THREADS", "OMP_NUM_THREADS"):
    os.environ.setdefault(_k, "4")
# Apple's Accelerate raises spurious floating-point flags in matmul. Outputs are
# checked for finiteness where it matters (see games.ratings_by_day, store.write).
np.seterr(all="ignore")
