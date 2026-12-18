# Goodreads Libby Userscript

Userscript that will search for the book you are looking at on Goodreads across all your libby libraries. Forked from [Dylancyclone](https://github.com/Dylancyclone/goodreads-libby-userscript) with the help of AI assistant.

## Installation

1. Make sure you have a browser extension that can run userscripts:

    * [Tampermonkey](https://www.tampermonkey.net/)
    * [Violentmonkey](https://violentmonkey.github.io/get-it/)
    * [Greasemonkey](https://addons.mozilla.org/firefox/addon/greasemonkey/)

2. Install:
    * Install the script directly from GitHub through this link: [Install](https://github.com/p1nkyy/goodreads-libby-userscript/raw/main/goodreads-libby.user.js).
   

## Usage

1. Open any book on Goodreads.
2. Below the book's description you'll see a **Libby results** panel.
   <img width="1605" height="1873" alt="userscript 1" src="https://github.com/user-attachments/assets/3a61ae41-7c38-4fab-be97-5e36f81a1bb3" />

3. Click **Edit libraries**, type or paste your libraries, and click **Save**
   
   <img width="1147" height="235" alt="image" src="https://github.com/user-attachments/assets/729c7769-a84d-4931-84e9-7d1aa94597c7" />


### Adding your libraries

In the **Edit libraries** box you can enter:

* **Library keys** — the short name a library uses on OverDrive or Libby.
* **OverDrive links** — for example `https://lapl.overdrive.com` or `https://nypl.overdrive.com...` (the script pulls out the key).
* **Libby links** — for example `https://libbyapp.com/search/queerliblib/...` (the script pulls out the key).

Separate entries with commas or new lines. Duplicates are ignored. The script looks up each library's display name automatically and remembers it.

Not sure of a library's key? Open the library's OverDrive or Libby search page in your browser and copy the address from the address bar — the script can read it from the link. A wrong key shows **library not found** in that row, and the rest still work.

### Seeing the results

After saving, each library gets a row with `X 📕 / Y 🎧` (eBooks / audiobooks). Click a count to open that library's search for the book.

Use the **Open links in** switch to choose whether the counts open in Libby or OverDrive. Your choice is remembered.

## Updating

Userscripts are set up to automatically update. You can check for updates from within the Greasemonkey or Tampermonkey menu, or click on the install link again to get the update.

## Issues

Please report any issues within this repository's [issue section](https://github.com/p1nkyy/goodreads-libby-userscript/issues).
