# Contributing

Everything in this repository is in English: code, comments, docs, commits and pull requests.

## Pull requests

- **One feature or fix per PR**, with its tests and docs. A change to the architecture or to the
  dictation protocol updates [`docs/architecture.md`](docs/architecture.md) or
  [`docs/dictation-protocol.md`](docs/dictation-protocol.md) in the same PR.
- **Branch:** `type/subject`, e.g. `feat/read-aloud`.
- **Title:** `type(scope): what it does`, e.g. `fix(backend): close the ASR stream on stop`. The scope
  is optional. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `style`, `ci`, `chore`.
- **Description:** follow the [template](.github/pull_request_template.md) and keep it short. Say
  what was not tested, too.
- **Merge:** squash, once CI passes and the PR is approved, then delete the branch. The PR title
  becomes the commit on `main`.

A merge to `main` deploys the site and the backend (see [`docs/deployment.md`](docs/deployment.md)).

How to run the app and its checks is in the [README](README.md).
