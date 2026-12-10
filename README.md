# DEFLAGRATOR · Web V1.33
Analog Mastering · Est. 1977

Standalone static website with local audio DSP, reconstructed from Web V1.27 and the documented desktop, mobile and Retro Cookies patches. The approved local iMac folder was not accessible, so any unshared local changes are not included.

## Run on your Mac
1. Extract the ZIP and open the extracted DEFLAGRATOR-Web-Project folder in VS Code.
2. Stop any previous Vite server on port 5173 (Ctrl+C in its Terminal).
3. Open VS Code's integrated terminal and run:

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173/. To test on a phone on the same trusted Wi-Fi: `npm run dev -- --host 0.0.0.0` and open the Network URL shown by Vite. Do not expose the development server to the public internet.

## Deploy
All audio processing is local. No backend, account or API keys required. Cloudflare Pages: deploy `site` directly (no build required), or use `npm run build` and output directory `dist`. The build copies the original static files without bundling the classic DSP scripts.

GitHub: https://github.com/djayrich/Deflagrator (develop). This archive is not a Git checkout; no remote files are changed by extracting it.

## Notes
The Retro Cookies wordmark assets are rendered images from the supplied font; the font file is not bundled. Verify the font's commercial-use licence before publishing. No PayPal integration is included because a payment link has not been supplied. Test audio/export on actual iOS and Android devices before release. Adjust the console while safely parked, not while driving.
