# Disabled GitHub Actions

These workflow definitions are retained for auditability but are outside `.github/workflows/`, so GitHub does not register or run them. This stops scheduled data refreshes, publication monitoring, and automatic deployments.

To reactivate a workflow deliberately, move its `.yml` file into `../workflows/` and push the change to `main`.
