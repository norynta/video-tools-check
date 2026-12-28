# Video tools check
Opens the public pages at https://norynta.com/try/video/ in real Safari on a Mac, Safari on an iPhone simulator, Chrome on an Android emulator, and Edge, Chrome and Firefox on Windows. Each run makes a video with every tool and checks the file. Nothing is uploaded and nothing here is secret.
Run it: Actions > Check > Run workflow.

## Clipwren editor tests

Open Auto captions and select a video to reveal Trim and merge. Add clips, set each start and end, and use Earlier or Later to change the order. The first clip in playback order sets the frame shape. Caption edits use import times so they stay attached to their source after a trim or reorder. Run captioning again to transcribe newly added files.

The app build installs the editor in the packaged copy of the shared video kit. To run the tests from a clean checkout with Node 24 and the sample kit from the release branch, use a temporary directory for the kit.

```sh
npm install --no-package-lock
npx playwright install chromium
kit=$(mktemp -d)
git archive origin/release site | tar -x -C "$kit"
cd app
npm ci
node scripts/build.mjs "$kit/site"
npm test
```

The Chromium tests use a local sample, deterministic speech timestamps and simulated purchase callbacks. They encode real MP4 files and check decoded frames. Native billing, device performance and model downloads need separate device tests.
