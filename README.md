# Thread Tags

Organize whole bb conversations by topic across projects. Right-click a thread, or long-press it on a phone, and choose **Add Tag**. Enter a new name, pick one of your five recent tags, or type the first letters to find an older one. Use the arrow keys to select a suggestion, Tab to complete it, and Enter to save. You can attach several tags to one thread and remove them under **On this thread**.

Open **All Tags** in the sidebar. Each group displays its thread count and expands independently. Select a project-and-title card to open the original chat. **By status** switches back to the previous sidebar list. bb synchronizes the list preference across windows. Tags and assignments live in SQLite on your bb server.

## Install

Requires bb 0.51.0 or later with Plugin SDK 0.6.216 or later. Works with the bundled thread list. BB Sidebar 0.3.11 adds its custom long-press menu and optional project colors and icons. No additional account or paid service is required.

```sh
bb plugin install saved-thread-tags@bb-community
```

## Develop

```sh
npm ci
npm run typecheck
bb plugin build
bb plugin install .
```

The footer icon is from Floating Notes (see ICON-LICENSE). Shelf styling and project colors are adapted from BB Sidebar (see sidebar-ui/LICENSE and sidebar-ui/THIRD_PARTY_NOTICES.md).
