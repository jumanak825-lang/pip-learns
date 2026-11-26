# Pip: add to lesson (Chrome extension)

Highlight text on any page, right-click, choose **Add to Pip's lesson**. Open Pip's Teach screen and
click **Add to lesson** on the card that appears.

Install (developer mode):
1. Open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and pick this `extension` folder.

Permissions: `contextMenus` (the right-click item) and `storage` (clips wait here until Pip takes
them). The bridge script runs only on Pip's own pages. Clips are plain text and never leave your
browser until you add them to a lesson.
