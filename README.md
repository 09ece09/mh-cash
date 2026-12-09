# mh-cash

Mobile-first and desktop-friendly customer billing and due management web app (PWA) with automatic cloud sync. Works in desktop browsers, Android Chrome, and iPhone Safari, and can be installed directly from the browser.

## Architecture

- **Public repo (`09ece09/mh-cash`)**: Hosts the static web application (`index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json`).
- **Private repo (`09ece09/mh-login`)**: Stores private customer records (`customer-data.json`) and gates access via a GitHub Personal Access Token.

## How to Sign In

1. Open the deployed **mh-cash** site in your browser (Safari on iPhone, Chrome/Edge on Android or desktop).
2. Enter your **Username** and a GitHub **Access Token** (Fine-Grained PAT with **Contents: Read and write** permission on `09ece09/mh-login`, or a classic PAT with `repo` scope).
3. Click **Sign In**. On first sign-in, `customer-data.json` is automatically initialized in `09ece09/mh-login` if it does not already exist.

## Install from Browser

- **iPhone (Safari)**: Open **mh-cash** in Safari, tap **Install mh-cash App** (or tap the **Share** button → **Add to Home Screen** → **Add**).
- **Android / Desktop (Chrome / Edge)**: Click the browser install icon in the address bar or use the **Install mh-cash App** button in the app.
