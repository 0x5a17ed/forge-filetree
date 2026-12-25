# Forge File Tree

Forge File Tree is a browser extension for people who read and review code on [Forgejo](https://forgejo.org) forges. It adds a sidebar with a file tree to every repository, and it turns into a review companion when you open a pull request. It works in Firefox and in Chromium-based browsers, on Codeberg and on self-hosted forges.

## Features

While you browse a repository, the sidebar offers the following:

- The complete tree of the branch, tag, or commit that you are looking at, including submodules, symbolic links, and vendored folders.
- A filter that finds files by any part of their path. Separate several terms with spaces.
- Icons for file types and folders.
- Folders that only contain another folder appear as a single row.
- Buttons that expand or collapse all folders at once.
- Names that are too long for the sidebar appear in full when you point at them.

When you open a pull request, a commit, or a comparison, the sidebar shows the changes instead:

- All changed files with their kind of change, changed lines, and number of conversations.
- Checkboxes that mark files as viewed. They stay in step with the ones on the page.
- A highlight that follows the file that you are reading. Files that the page has not loaded yet load when you select them.
- A second tab with all files of the repository at the head of the pull request.

The sidebar follows the theme of the forge. You can resize it, or unpin it so that it only appears when you need it.

## Requirements

The extension requires Firefox 140 or later, or a browser based on Chromium 130 or later. It is tested against Forgejo 15 and Forgejo 17.

## Install the extension from source

Before you begin, install [Node.js](https://nodejs.org) 22.12 or later.

1. In the root of this repository, install the dependencies:

   ```sh
   npm ci
   ```

2. Build the extension for your browser:

   ```sh
   npm run build          # Chromium
   npm run build:firefox  # Firefox
   ```

3. Load the extension:
   - In Chromium, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the `.output/chrome-mv3` folder.
   - In Firefox, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select the `.output/firefox-mv3/manifest.json` file. Firefox removes temporary add-ons when it closes.

To confirm that it works, open a repository on [Codeberg](https://codeberg.org/explore/repos). The file tree appears on the left.

## Use a self-hosted forge

Codeberg works without any setup. Every other forge needs your permission first, so that the extension cannot read any page that you did not choose.

1. Open a page of your forge.
2. Click the **Forge File Tree** button in the toolbar of your browser.
3. Click **Show file tree here** and confirm the question of your browser.

You can also enter the address of a forge in the settings of the extension. Remove a forge there to withdraw the permission.

Browsers grant access to a host name and not to a single port. If you allow `http://localhost:3000`, the extension also runs on forges at other ports of `localhost`.

## Use the keyboard

The following shortcuts work on every page with a sidebar. You can change the first two in the extension settings of your browser.

| Shortcut                                     | Action                                     |
| -------------------------------------------- | ------------------------------------------ |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> | Show or hide the sidebar                   |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> | Go to the filter                           |
| <kbd>Enter</kbd> in the filter               | Open the first match                       |
| <kbd>↑</kbd> <kbd>↓</kbd> in the tree        | Move between rows                          |
| <kbd>←</kbd> <kbd>→</kbd> in the tree        | Close or open a folder                     |
| <kbd>Enter</kbd> in the tree                 | Open the file, or open or close the folder |
| <kbd>Ctrl</kbd>+<kbd>C</kbd> in the tree     | Copy the path. Use <kbd>⌘</kbd> on macOS.  |

## Privacy

The extension only talks to the forge that you are visiting. It uses the session of your browser, so private repositories work and no access token is necessary. It does not collect any data.

Your browser stores the settings and the width of the sidebar. The state of the tree and a copy of the settings stay in the tab and disappear when you close it.

## Known limits

- Forgejo leaves vendored files, such as the contents of `vendor` and `dist`, out of its list of files. The tree shows them, but the filter and the number of files only include them after you have opened their folder.
- Some forges withhold the list of files, for example to keep crawlers out. The tree then loads each folder when you open it, and the filter only finds files in those folders. The sidebar tells you when this is the case.
- You cannot expand all folders at once in repositories with more than 500 folders, or when the forge withholds the list of files. The forge has to deliver a page for each open folder that comes into view.
- Forgejo 15 only names the changed files that the page has loaded. The sidebar shows a number such as `5+` and offers to load more.

## Develop the extension

Start a browser with the extension, which reloads whenever you change the code:

```sh
npm run dev          # Chromium
npm run dev:firefox  # Firefox
```

The following commands check your changes:

| Command                | Purpose                                                                |
| ---------------------- | ---------------------------------------------------------------------- |
| `npm run check`        | Checks types, code style, and formatting, and runs the unit tests      |
| `npm run test:e2e`     | Tests both browsers against real forges                                |
| `npm run lint:firefox` | Checks the Firefox build against the rules of the Mozilla add-ons site |

### Run the end-to-end tests

The end-to-end tests start disposable Forgejo containers, fill them with test data, and remove them afterwards. They require Podman or Docker, Firefox, and either Chromium or Chrome for Testing. Regular builds of Chrome do not load extensions from the command line.

If the tests cannot find a program, set the matching environment variable to its path or, for the last one, to its name:

| Variable           | Program                          |
| ------------------ | -------------------------------- |
| `CHROME_BINARY`    | Chromium or Chrome for Testing   |
| `CHROMEDRIVER`     | ChromeDriver of the same version |
| `FIREFOX_BINARY`   | Firefox                          |
| `GECKODRIVER`      | geckodriver                      |
| `CONTAINER_ENGINE` | `podman` or `docker`             |

### Find your way around the code

The source code is divided by responsibility:

- `src/forge`: Everything that depends on the pages of Forgejo. Start here when a new version of Forgejo breaks something.
- `src/tree`: Turns paths into a filtered and sorted tree. It knows neither the browser nor Forgejo.
- `src/sidebar`: The user interface on the pages of a forge.
- `src/sites`: Permissions, and the decision where the sidebar runs.
- `src/settings`: Preferences and their form.
- `src/file-icons`: Maps file names to icons. `modules/file-icons.ts` adds the images to the build.
- `src/entrypoints`: The background script, the content script, the popup, and the settings page.

The **About** view lists every package that ends up in the extension. When this set changes, the build fails and tells you which entry of `modules/bundled-software.ts` to add or remove.

The unit tests use trimmed pages of real Forgejo servers in `tests/unit/fixtures`.

### Record a change

The [changelog](CHANGELOG.md) consists of small change files, which [wandelzeug](https://github.com/pkgshed/wandelzeug) collects for each release. After you [install its `wlz` command](https://github.com/pkgshed/wandelzeug#install), record every change that users notice, and commit the change file together with the change:

```sh
wlz new
```

If users do not notice your change, record that instead:

```sh
wlz new --empty
```

Every pull request needs one of the two.

### Publish a release

Releases need the `wlz` command and [the `frz` command of freigabezeug](https://github.com/pkgshed/freigabezeug#install).

1. On the `main` branch, look at the version that the recorded changes lead to:

   ```sh
   frz plan
   ```

2. Create the release. This moves the changes to the changelog, raises the version of the package, and creates a commit and a tag:

   ```sh
   frz release
   ```

3. Push the commit and the tag:

   ```sh
   git push --follow-tags
   ```

The **Release** workflow on GitHub then tests the version and packages it for Firefox. You find the archives in the `firefox` artifact of the workflow run. When the workflow is connected to Mozilla, it also submits the version to [addons.mozilla.org](https://addons.mozilla.org), where it appears after Mozilla has approved it.

To create the archives yourself, run `npm run zip:firefox` for Firefox or `npm run zip` for Chromium. They appear in the `.output` folder.

### Connect the workflow to Mozilla

The workflow can only add versions to an existing listing, so the first version needs some work by hand:

1. In the [Developer Hub](https://addons.mozilla.org/developers/), submit the archives from the `firefox` artifact. Take the texts and pictures from [store/listing.md](store/listing.md).
2. [Create API credentials](https://addons.mozilla.org/developers/addon/api/key/).
3. In the settings of the GitHub repository, create an environment with the name `firefox-add-ons`.
4. Under **Deployment branches and tags**, add a rule that only allows tags that match `v*`. The credentials act for your whole Mozilla account, and this keeps them away from other workflows.
5. Add the credentials to the environment as the secrets `FIREFOX_JWT_ISSUER` and `FIREFOX_JWT_SECRET`.
6. Create a repository variable for GitHub Actions with the name `SUBMIT_TO_MOZILLA` and the value `true`.

From then on, the workflow submits every version that you release.

### Reproduce a release

Anyone can check that a release for Firefox matches its source code. Releases are built on Ubuntu 24.04 with Node.js 24.14.0 and npm 11.9.0, which comes with this version of Node.js.

1. Extract the source archive, or check out the tag of the release.
2. In that folder, install the dependencies and build the extension:

   ```sh
   npm ci
   npm run build:firefox
   ```

3. Extract the extension to another folder, and compare it with the result:

   ```sh
   diff --recursive EXTENSION_FOLDER .output/firefox-mv3
   ```

   Replace `EXTENSION_FOLDER` with the path of the extracted extension. If the files are identical, the command prints nothing.

## Licence

The code is available under the [MIT No Attribution licence](LICENSE) (MIT-0). The file icons come from the [vscode-icons project](https://github.com/vscode-icons/vscode-icons) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). To see all software that the extension contains, with versions and licences, open the settings of the extension and click **About**.
