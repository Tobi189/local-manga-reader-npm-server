# Koma

A local manga reader for Node.js 22.14 or newer. The React client, typefaces and icons are served locally. The library starts empty. No account or external service is needed.

## Start

Extract the ZIP to a writable folder. Install Node.js with npm if needed. On Windows, double-click **start-and-open.bat**. It checks the installed packages, installs missing ones, builds when needed and opens your browser after the server starts. Leave the console open while reading. Press Ctrl+C to stop.

On any supported system, open a terminal in the extracted Koma folder and run

```sh
npm install
npm start
```

Open [localhost:5173](http://localhost:5173). Installation needs internet access. Reading, importing, exporting, testing and rebuilding work offline once the packages are installed. Keep the development dependencies installed for builds. If the port is in use, stop the other server or set the PORT environment variable.

## Use your own library

Each folder immediately inside `library` is a manga. Inside it, each folder represents one chapter or volume. For example, these files describe a series with two chapters.

```text
library/春の風/cover.webp
library/春の風/Chapter 1/1.jpg
library/春の風/Chapter 1/2.jpg
library/春の風/Chapter 2/001.png
```

You can point **MANGA_LIBRARY** at the existing parent of your manga folders, with no conversion. For example, in PowerShell

```powershell
$env:MANGA_LIBRARY = 'D:\Manga'
npm start
```

The scanner reads nested chapter images in natural path order. JPG, JPEG, PNG, WebP, BMP and GIF are supported. Hidden names, symlinks and __MACOSX directories are skipped. Keep a single cover named cover with a supported extension. Use the circular arrow in Library or reload after external changes.

- **Add manga** creates a folder. Drop a cover on an existing book or use the image button. Confirming a replacement writes cover.ext, replacing a same-name cover. Other recognized covers move to hidden .previous files to prevent stale matches.
- **Add chapters** accepts ZIP, CBZ and RAR. Pick multiple archives or drop them on the chapter view. Review and confirm. Each archive becomes a folder named after its filename. Existing chapters are skipped. Nested images are sorted and saved with sequential names. Manually placed pages retain their names. The original archives on your device remain untouched.
- The browser submits the batch one archive at a time and reports failures individually. Limits are 24 MiB per cover, 512 MiB per archive, 5,000 entries, 128 MiB per page and 2 GiB expanded per archive. Use single-part, unencrypted archives. RAR decoding needs additional RAM. Split very large files into chapters or place extracted folders directly in the library.
- **Continue reading** opens the last available chapter. Use the play link under a cover to resume a different series. Progress is chapter-based. A reopened chapter starts at the beginning.

## Reader

Choose a chapter in the newest-first list. The reader follows ascending chapter order. Use the top selectors to switch titles and chapters. The eye hides controls, and the small eye in the corner brings them back. Fullscreen appears when supported by the browser.

Vertical mode scrolls continuously. Adjust the bottom slider from 0 to 10 pixels. The default gap is 10 pixels. Switch to RTL spreads with the mode button. Page 1 sits on the left. The next spread shows 3 on the left and 2 on the right.

| Action | Input |
| --- | --- |
| Advance a spread | Left arrow or tap the left side |
| Go back a spread | Right arrow or tap the right side |
| Previous chapter from its beginning | Shift + Left |
| Next chapter from its beginning | Shift + Right |
| Go back to the previous chapter's last spread | Go back from the first spread |

Arrow shortcuts pause when editing a field or using a selector. Turning past the last spread opens the next chapter. The controls at the ends of the chapter selector always start at the beginning of the destination.

Download the current spread from the bottom bar. Open reader settings for PNG or JPG, JPG quality and separate left/right downloads. PNG is the default. Exports preserve original pixel dimensions, center shorter images vertically and fill blank areas with white. Animated images export a still frame. Extremely large spreads may exceed your browser's canvas or memory limits. Try individual downloads in that case.

## Settings, backups and compatibility

Settings and chapter history share one local file, `data/state.json`. Set KOMA_DATA to use a different state directory. Stop the server before restoring or editing the file. Back up the library and data together. A version 1 file with mode, lastOpened, lastChapterByManga, openedAt and settings can be copied into data before startup. Missing fields receive defaults. Malformed JSON is backed up beside the original. One server process should own each library and data directory. All connected browsers share preferences and reading progress. Refresh to see changes from other devices.

## Optional network access

By default the server binds to 127.0.0.1. To share on a trusted private IPv4 network, stop it and run

```sh
npm start -- --share
```

Click **Sharing on** or the radio icon and copy a detected URL. Open it on a device on the same network. Allow the server through your firewall only on private networks. If no address is listed, check that your computer has an address in 10/8, 172.16/12 or 192.168/16. Disable sharing by restarting without --share.

Anyone who can reach the server can read and upload unless you set MANGA_PASSWORD before startup. For example, in PowerShell

```powershell
$env:MANGA_PASSWORD = 'replace-with-your-own-password'
npm start -- --share
```

On macOS or Linux use `MANGA_PASSWORD='your-own-password' npm start -- --share`. The variable also works in local mode. Sign out with the exit icon. Sessions use HTTP-only cookies, expire after seven days and are invalidated on restart. HTTP traffic is unencrypted. Use a trusted LAN only. Do not expose this server through port forwarding or a public proxy.

## Development

- `npm run dev` starts Express with Vite middleware on the same port. Restart after changing backend files.
- `npm run build` checks all TypeScript in strict mode and builds the client into dist.
- `npm start` builds missing or stale client assets and runs the server using tsx.
- `npm test` runs Node tests for page pairing, chapter boundaries, sorting, paths, state recovery, authenticated imports and restart persistence. Tests use temporary folders and a separate port.

The shared types and spread functions live in shared.ts. The server modules separate access control, metadata scanning, imports and state. The client separates the library, reader, export logic, dialogs and API calls. The RAR decoder runs in a child process. Font licenses are in licenses. Dependencies and their licenses are listed in package-lock.json and the installed package directories.
