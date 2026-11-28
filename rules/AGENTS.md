# Local File Quick-Open Rule

Whenever you **create, modify, merge, or export** local office, binary, archive, or image files (such as `.pptx`, `.docx`, `.xlsx`, `.pdf`, `.zip`, `.png`, `.jpg`, etc. — files that show an unavailable binary preview when clicked via `file:///` links in Antigravity Desktop):

1. **Always** call the `show_file_actions` tool from the `local-file-launcher` plugin, passing the absolute path(s) of the generated/modified file(s) along with an optional concise `note`.
2. The inline card displays **only clean file names** (no long path clutter) and lets the user click **Open** (default OS app) or **Open Folder** directly in chat.
3. If the user explicitly asks to open a local file or folder externally, also call `show_file_actions` to present the action card.
