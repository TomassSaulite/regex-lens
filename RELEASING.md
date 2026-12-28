# Releasing @sauliskalns/why-no-match

1. Confirm the intended version in package.json and package-lock.json. Verify that CI passed for the exact commit and the working tree is clean.
2. Run `npm ci` and `npm run check` with Node 24. This builds the demo, installs the tarball in a temporary project and checks the README example.
3. Open `site/index.html` in a browser. Try the examples, edit the flags, and check that an invalid expression can be corrected.
4. Run `npm publish --dry-run` and inspect the file list. Only compiled ESM, declarations, package metadata, README and LICENSE belong in the archive.
5. Check the registry, account and name with `npm config get registry`, `npm whoami` and `npm view @sauliskalns/why-no-match`. A missing registry entry does not guarantee permission to publish.
6. Only when approved, run `npm publish --access public` from the checked commit. A public npm package exposes the distributed code even when the GitHub repository is private.
7. Verify the published version by installing it in a fresh project. Tag the released commit and attach the standalone demo to the GitHub release.

The CI workflow runs checks only. It has no publication credentials.
