# Quick Apply Assistant Prototype

A local Chrome/Edge Manifest V3 prototype for reviewing and preparing applications that stay inside SEEK or Indeed.

## Current capabilities

- Detects whether a visible Apply action appears to remain on SEEK or Indeed.
- Extracts a job title, company, description and visible application fields.
- Scores the listing against locally saved skills.
- Proposes answers only from the approved local profile.
- Generates a factual cover-letter draft from approved evidence.
- Requires approval before filling visible fields.
- Cancels approval if the page or question set changes.
- Never clicks a final Submit button.

This is an early prototype. Platform layouts change frequently, so always inspect every field and attachment manually.

## Install locally

1. Extract the project folder.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the `quick-apply-assistant` folder.
5. Open the extension's options page and complete the approved applicant profile.
6. Open a SEEK or Indeed listing and select the extension icon.

If the listing was already open when the extension was installed or reloaded, refresh that tab once. The extension also attempts to attach its page reader automatically when needed.

Version 0.1.2 removes a URL pre-check that could incorrectly reject a valid listing when the browser did not expose the active tab's URL to the popup.

Version 0.1.3 improves SEEK and Indeed detection in Microsoft Edge and includes the detected hostname in unsupported-page errors.

Version 0.2.0 changes analysis to a page-first model. Pressing the analysis button reads all visible text on the current page, identifies the listing and platform from that content, and then determines whether Quick Apply filling is available. Platform adapters may improve metadata but no longer block analysis.

Version 0.3.0 replaces the short generic cover-letter template with job-theme extraction and evidence ranking. Letters now change structure for support, software, data and general roles, show the tailoring signals used, and select up to three approved evidence examples based on the listing.

Version 0.4.0 adds an optional OpenAI-powered local companion service. The API key stays in `service/.env`, the extension sends only the job listing, applicant name, skills and approved evidence, and the service requires structured grounded output. The local generator remains available when the service is stopped.

Version 0.4.1 fixes Microsoft Edge access to the local service by using valid localhost host-permission patterns and supporting private-network preflight requests.

Version 0.4.2 routes local AI requests through the extension background service worker instead of the popup. This uses extension host permissions directly and returns detailed service, credential and API errors.

## Enable AI cover letters on Windows

1. Install Node.js 20 or newer.
2. In the `service` folder, copy `.env.example` to a new file named `.env`.
3. Replace `replace_with_your_api_key` with your API key. Do not add quotes.
4. Double-click `start-edge-service.bat` and leave the window open.
5. Reload extension version 0.4.0 in `edge://extensions`.
6. Analyse a listing and select **Improve with AI**.

Never share or commit the `.env` file. API usage is billed through your OpenAI API account.

## Safe testing

Start on job listing pages without submitting applications. Open a Quick Apply form, run **Analyse this listing**, verify detected fields, and use test values only where appropriate. The prototype does not upload resumes or click Submit.

## Prototype limitations

- Page selectors are best-effort and require testing against current SEEK and Indeed layouts.
- Radio buttons and checkboxes remain manual.
- Resume uploads and PDF cover-letter generation are not implemented yet.
- Cover letters are generated locally from a deterministic template; no AI service is connected.
- Tracker updates are not connected.
- Profile values use browser local storage and are not yet encrypted beyond browser-profile protections.
