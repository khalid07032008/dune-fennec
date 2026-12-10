# Dune Fennec

Dune Fennec is a pixel-art waitlist with a desert intro, a portrait gallery, and four X quests. The Google Apps Script web app saves completed wallet submissions in Google Sheets.

## Deploy with Google Apps Script

1. Open the Google Sheet that will receive the waitlist. Copy the spreadsheet ID from its URL between `/d/` and `/edit`.
2. Open Extensions → Apps Script. Add the contents of `Code.gs` to the script file and the contents of `Index.html` to an HTML file named `Index`.
3. In Project Settings → Script properties, set `WAITLIST_SPREADSHEET_ID` to the spreadsheet ID.
4. Deploy a Web app, set **Execute as** to **Me**, and choose the audience for the waitlist. Share the `/exec` URL. [Google Apps Script deployment guide](https://developers.google.com/apps-script/guides/web)
5. The first username submission creates the **Dune Fennec Waitlist** tab. Entries at step 5 include a public wallet address and submission timestamp.

The browser interface uses `google.script.run` and must be served by Apps Script. The Sheet stays under the owner's control. The follow and repost steps use visitor confirmations, and the reply and post steps validate the submitted X link format and username.

The Pixelify Sans license is in `Pixelify-Sans-OFL.txt`.
