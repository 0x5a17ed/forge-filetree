# Listing on addons.mozilla.org

These are the texts and pictures for the page of the extension on [addons.mozilla.org](https://addons.mozilla.org). Change them here first, then copy them to the [Developer Hub](https://addons.mozilla.org/developers/). The **Release** workflow does not touch the listing.

## Name

Forge File Tree

## Summary

A file tree sidebar for Forgejo. Browse repositories without losing your place, and review pull requests file by file. Works on Codeberg and on self-hosted forges.

## Description

Forge File Tree adds a sidebar with a file tree to every repository on Codeberg and on other forges that run Forgejo. When you open a pull request, it turns into a review companion.

While you browse a repository:

- See all files of the branch, tag, or commit that you are looking at.
- Find files by any part of their path.
- Tell files apart by their icons.
- Expand or collapse all folders at once.

While you review a pull request, a commit, or a comparison:

- See all changed files with their changed lines and conversations.
- Mark files as viewed. The checkboxes stay in step with the ones on the page.
- Keep track of the file that you are reading.
- Switch to all files of the repository without leaving the pull request.

Codeberg works right away. To use a self-hosted forge, open one of its pages, click the button of the extension in the toolbar, and allow access. The extension runs on no other site.

The extension does not collect any data. It only talks to the forge that you are visiting.

This is an independent project. It is not affiliated with Forgejo or Codeberg.

## Pictures

Upload the pictures in this order. The captions also describe them to people who cannot see them.

1. [browse.png](screenshots/browse.png): The file tree next to the source code of a file
2. [review.png](screenshots/review.png): The changed files of a pull request with the progress of the review
3. [filter.png](screenshots/filter.png): Files that match a filter, in the dark theme
4. [settings.png](screenshots/settings.png): The settings with the list of forges

## Other fields

| Field             | Value                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Categories        | Web Development                                                                             |
| Homepage          | <https://github.com/0x5a17ed/forge-filetree>                                                |
| Support site      | <https://github.com/0x5a17ed/forge-filetree/issues>                                         |
| Licence           | A custom licence named "MIT No Attribution" with the text of the [LICENSE](../LICENSE) file |
| Privacy policy    | None, because the extension does not collect any data                                       |
| Platforms         | Firefox only. The extension is not tested on Android.                                       |
| Notes to reviewer | The value of `approval_notes` in [firefox-metadata.json](firefox-metadata.json)             |
