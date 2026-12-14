# Brand: emruz-brand (#101)

The assistant name and the emruz.com brand come from [Emruz/emruz-brand](https://github.com/Emruz/emruz-brand), pinned as a git submodule at `vendor/emruz-brand`. Never type these values in `src`.

## What the site reads

| File | Read by | Used for |
|---|---|---|
| `vendor/emruz-brand/shared.json` (`assistant_name`) | `src/lib/brand.ts` (`ASSISTANT_NAME`) | The emruz.com chat's name, screenshot alt text |
| `vendor/emruz-brand/products/emruz/brand.json` | `src/lib/brand.ts` (`BRAND`, `BRAND_NAME`) | The chat's site name; `tests/brand.test.mts` checks the color tokens and the heading and body fonts in `src/app/globals.css` still match it |

Both are JSON imports, read at build time. Nothing is fetched at runtime, so the site works offline.

The chat module gets the name through `@chat-host` (`assistantName`). The default bot of the host's own site (emruz.com: key `questions`) shows that name instead of its stored one; the bot's page in chat settings says so. Other bots and customer sites keep their own names.

## Checks

- `tests/brand.test.mts` fails when the assistant name is typed anywhere in `src` (the CI grep check).
- `scripts/brand-pin.sh` compares the pinned commit with the newest emruz-brand release (`gh release view --repo Emruz/emruz-brand --json tagName --jq .tagName`). CI (`checks.yml`) and `npm run local` only warn; `npm run ship` stops when the pin is behind or the check can't run.
- CI checks out the submodule (`submodules: true` in `checks.yml` and `security.yml`). Netlify clones submodules itself.

## After cloning

```zsh
git submodule update --init vendor/emruz-brand
```

`npm run local` does this.

## Bump the pin

```zsh
gh release view --repo Emruz/emruz-brand --json tagName --jq .tagName
git -C vendor/emruz-brand fetch --tags
git -C vendor/emruz-brand checkout v26.12.6
git add vendor/emruz-brand
npm test
```

Use the tag the first command prints in place of v26.12.6. Read that release's CHANGELOG first: a renamed or removed key breaks the JSON import, and a changed color or font needs `src/app/globals.css` updated in the same commit (the test says which token). Commit with the issue number. Tags use the vYY.MM.N form; don't pin the older v20YY.MM.N or motiv-v tags.

## If emruz-brand becomes private

Before making it private (a new issue; one small code change):

1. Netlify: generate the site's deploy key (Site configuration, Build and deploy, Deploy key) and add it to emruz-brand as a read-only deploy key (GitHub: emruz-brand Settings, Deploy keys). Netlify uses that key only for submodules, and only with an SSH URL, so change the `url` in `.gitmodules` to `git@github.com:Emruz/emruz-brand.git` (then `git submodule sync`).
2. GitHub Actions: `github.token` can't read another private repo. Add a fine-grained token with Contents read on Emruz/emruz-brand as a repository secret, pass it as `token:` to the checkout steps with `submodules: true`, and as `GH_TOKEN` to the brand pin step. Check that the checkout still fetches the SSH URL.
3. Your Mac: git needs SSH access to GitHub for the new URL, and `gh` read access to emruz-brand (an org member has it).
