# Local File Quick-Open Rule

Whenever you **create, modify, merge, export, or deliver key local files** to the user in chat — including **code/scripts** (`.ts`, `.js`, `.py`, `.ps1`, `.sh`, `.json`, `.html`, etc.), **text/docs** (`.txt`, `.md`, `.log`, `.csv`), and **office/binary/media/archive files** (`.pptx`, `.docx`, `.xlsx`, `.pdf`, `.zip`, `.png`, `.jpg`, etc.):

1. **Always** call the `show_file_actions` tool from the `local-file-launcher` plugin once near the end of your turn, passing the absolute path(s) of the key created/modified/delivered file(s). (Exclude incidental read-only exploration files that weren't created, edited, or delivered to the user.)
2. The inline card displays **clean filenames** without raw path clutter and adapts actions automatically:
   - **Code / text / script files**: open safely in Antigravity's side pane or auto-detected local editors (VS Code, Cursor, Notepad++, Notepad) without executing scripts.
   - **Office / PDF / image / archive files**: open directly in the system default OS app or open the containing folder.
3. If the user explicitly asks to open or inspect a local file or folder, also call `show_file_actions` to present the action card.
