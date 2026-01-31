# URL Redirect Helper

A Chrome extension that helps developers quickly redirect from production/staging URLs to any URL (like: localhost) while preserving the full path and query parameters. **Captures the initial redirect URL** so you don't lose query parameters (like auth tokens) when the page internally redirects.

## Features

- **URL Capture**: Automatically captures the initial redirect URL when you navigate to a configured domain (preserves tokens and query params even if the page internally redirects)
- **One-Click Redirect**: Instantly redirect captured or current URLs to localhost
- **Multiple Mappings**: Configure multiple URL mappings (prod → local, staging → local, etc.)
- **Preserve URL Structure**: Path, query parameters, and hash fragments are all preserved
- **Visual Indicator**: Badge notification when a URL is captured
- **Easy Configuration**: Add, edit, and delete mappings through the popup UI

## Installation

### From Source (Developer Mode)

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" using the toggle in the top right corner
4. Click "Load unpacked"
5. Select the `url-redirector-extension` folder
6. The extension icon should appear in your browser toolbar

## Usage

### Adding a URL Mapping

1. Click the extension icon in the toolbar
2. Click the settings (gear) icon or "Add Your First Mapping" button
3. Click "Add New Mapping"
4. Fill in the form:
   - **Name**: A label for this mapping (e.g., "Prod to Local")
   - **Source Domain**: The domain to match (e.g., `my-project.com`)
   - **Target URL**: The redirect destination (e.g., `localhost:3000`)
5. Click "Save"

### Redirecting (with URL Capture)

The extension automatically captures the **initial URL** when you navigate to a configured domain. This is useful when:
- You get redirected from a login page with a token: `my-project.com/callback?token=abc123`
- The page then internally redirects to another route (losing the token in the URL)
- The extension captures the original URL with the token!

**How it works:**

1. Navigate to a page that matches one of your configured source domains
2. The extension icon will show a green badge "!" indicating a URL was captured
3. Click the extension icon
4. You'll see a green "Captured Redirect URL" section showing the original URL
5. Click "Redirect to Localhost" to go to localhost with all original query parameters

**Manual redirect (for current URL):**
- If you just want to redirect the current visible URL, use the mapping buttons below the captured section
- The matching mapping will be highlighted in green

### Example

**Scenario:** You login at `my-login-sample.com` and get redirected to `my-project-sample.com/callback?token=abc123`. The app then internally redirects to `/dashboard` (losing the token).

**With this extension:**

1. Configure a mapping:
   - **Source**: `my-project-sample.com`
   - **Target**: `localhost:6500`

2. Login at `my-login-sample.com`
3. When redirected to `my-project-sample.com/callback?token=abc123`:
   - Extension captures this URL (badge shows "!")
   - Page internally redirects to `/dashboard`
4. Click extension icon → See captured URL with token
5. Click "Redirect to Localhost"
6. You're now at: `http://localhost:6500/callback?token=abc123`

### Managing Mappings

1. Click the extension icon
2. Click the settings (gear) icon
3. Here you can:
   - **Edit**: Click the pencil icon to modify a mapping
   - **Delete**: Click the trash icon to remove a mapping

## Configuration Tips

- For localhost URLs, HTTP protocol is used automatically
- For other URLs, HTTPS is used by default
- You can configure multiple targets for the same source (e.g., "Prod to Local Backend", "Prod to Local Frontend")

## Customizing Icons

The extension includes placeholder icons. To customize:

1. Replace the files in the `icons/` folder:
   - `icon16.png` (16x16 pixels)
   - `icon48.png` (48x48 pixels)
   - `icon128.png` (128x128 pixels)
2. Reload the extension in `chrome://extensions/`

## Permissions

The extension requires the following permissions:

- `activeTab`: To read the current tab's URL and redirect it
- `storage`: To save your URL mappings and captured URLs
- `tabs`: To update the tab URL when redirecting
- `webNavigation`: To monitor navigations and capture initial redirect URLs
- `<all_urls>` (host permission): To detect navigations to any configured domain

## Development

### Project Structure

```
url-redirector-extension/
├── manifest.json          # Extension configuration
├── background.js          # Service worker
├── popup/
│   ├── popup.html         # Popup UI
│   ├── popup.css          # Styles
│   └── popup.js           # Popup logic
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

### Making Changes

1. Edit the source files
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes

## License

MIT License - Feel free to use and modify as needed.
