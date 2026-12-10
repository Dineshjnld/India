# Contributing to IndiaMonitor

Choose a project on the board and agree on a small outcome with its maintainers. Link your pull request to the project or issue. Include what changed, how you verified it, and any effects on accessibility, privacy, or data sources.

Run `npm test`, `node scripts/check-feeds.mjs`, and the browser smoke tests in the README. For interface changes, include a desktop and mobile preview and check keyboard navigation and reduced motion.

Maintainers should require the frontend check and an independent review for changes to main. Review workflow, vendor, and boundary data changes explicitly. The scheduled feed jobs validate both snapshots before staging the intended feed. Their current direct-push permissions need to be reconciled with any branch rules before enforcement.

Use public or synthetic data in issues, fixtures, and screenshots. Share a minimal description when requesting a private channel to report a security or privacy issue.
