# PureSKU Image & Alt-Text Auditor (Chrome Extension)

A lightweight, 100% local Manifest V3 Chrome extension by [PureSKU](https://puresku.com) that audits any product page or online store in 1 click:

- Finds images missing `alt` text and highlights them directly on the page
- Flags legacy JPG/PNG images that could be served as WebP/AVIF
- Detects heavy images (> 250 KB) and oversized dimensions
- Copies a clean CSV report to your clipboard

## Privacy

- Runs 100% locally in your browser using `activeTab` and `scripting` permissions only when you click the extension icon.
- Zero analytics, zero tracking, zero external API calls.

## Local Testing

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.
