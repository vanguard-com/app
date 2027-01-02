# Instructions for AI agents

llumi (formerly Lumi) is an Expo / React Native camera app for blind and low-vision people.
Read [docs/HANDOVER.md](docs/HANDOVER.md) before changing anything or making a release.
For Google Play, follow [docs/storefront/play/README.md](docs/storefront/play/README.md) step by step.

- Every control needs a spoken label, a role and a large touch target. Spoken text lives in `src/i18n/en.ts`.
- Keep the blue look, the glass style and the current screens unless the owner asks for a change.
- llumi says how a face "may look". Never write that it detects feelings or identifies people.
- Run `npm run check` and `npm run release:check` before pushing. Do not skip or delete tests to make them pass.
- Work on a branch, open a pull request and merge once its checks pass.
- Never commit or print keys, tokens, keystores or testers' personal details.
- Never upload a bundle built by GitHub Actions to a store. It is signed with a public test key.
