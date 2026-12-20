# Sidebar

Turn Chrome bookmark folders into spaces. Each space has its own favorites and
a collapsible bookmark tree, with open tabs from the current window below.

Requires **Chrome 141 or later**. The interface is in Japanese. No build step or server is required.

## Install

1. Download and extract the repository ZIP, or clone the repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Open **Sidebar** from Chrome’s Extensions menu.

## Set up your spaces

Click the sliders icon and choose a parent bookmark folder from the first
dropdown. Each direct subfolder becomes a space. For example, choose your
bookmarks bar to switch between folders like **Work** and **Personal**.
All spaces share the same Chrome profile and open tabs.

- Drag a tab to the top to pin it in the current space.
- Drag a tab into a folder to save it as a Chrome bookmark.
- Press `/` in the panel to search bookmarks and tabs. Press `Esc` to clear the search.

To change the keyboard shortcut, open `chrome://extensions/shortcuts`.

## Privacy

Sidebar reads bookmarks, tab titles, URLs, and favicons from Chrome. It stores
settings, pinned links, and tab associations locally. It sends no data to an
external service. Bookmarks you create follow your Chrome sync settings.

## License

[MIT](LICENSE)
