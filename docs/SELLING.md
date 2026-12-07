# Selling JobTrack Pro (Single-File Edition)

This edition is the easiest to sell: the buyer gets one HTML file and double-clicks it. There is no hosting, install or setup.

---

## 1. Fill in your details (5 minutes)

Edit **one file**: `src/js/site-config.js`.

| Setting | What to enter | Where it appears |
|---|---|---|
| `sellerName` | Your business or trading name | Privacy Policy, Terms |
| `sellerCountry` | The law that governs your Terms, e.g. `England and Wales` | Terms §9 |
| `supportEmail` | A mailbox you check | Privacy, Terms, Settings > About & privacy |
| `refundDays` | e.g. `14`, or `0` if you offer no refunds | Terms §5 |
| `legalUpdated` | Today's date, `YYYY-MM-DD` | Privacy and Terms |

Empty fields are replaced with neutral wording, so the app never shows a broken link or a placeholder. Set your price in the store; the app shows no pricing.

Also replace "the copyright holder of JobTrack Pro" in `LICENSE.md` with the same name.

## 2. Build the release

```bash
npm install
npx playwright install chromium   # once, for the tests
npm run test:e2e                  # every check must pass
npm run release                   # refuses to run until step 1 is complete
```

`npm run release` writes:
- `JobTrack-Pro.html`, the file itself, with your details built in;
- `dist/jobtrack-pro-single-file-v<version>.zip`, containing `JobTrack-Pro.html`, `START_HERE.md` and `LICENSE.md`. Upload this ZIP to your store.

Commit the rebuilt `JobTrack-Pro.html` so the repository copy matches what you sell.

## 3. Licensing: what a single file can and can't do

A file that runs entirely on the buyer's computer **cannot verify a licence**. Anyone with a copy can open it. Licence keys checked inside the file would be easy to bypass, so the product doesn't pretend to have them. The Terms of Use and `LICENSE.md` set out the personal-use licence. This is the honest trade-off for a private product with no server.

## 4. Set up the store

Gumroad, Lemon Squeezy, Payhip, Paddle, Stripe Payment Links and Etsy (digital) all deliver a ZIP after payment. For Etsy, use the copy in [`ETSY_LISTING.md`](ETSY_LISTING.md).

Suggested listing:

> **JobTrack Pro – Take Control of Your Job Search**
> Every application. Every interview. Every opportunity. One place.
> A private job application tracker in a single file. Double-click to open. No install, no account, no subscription and no internet needed.
> - Dashboard, pipeline board, interview and follow-up tracking, calendar
> - Resume builder with sixteen templates, including fifteen ATS-friendly one-column designs
> - 8 professional email templates, salary comparison, reports and CSV export
> - Built-in backup and restore
> - For Windows, Mac and Linux computers (Chrome or Edge recommended)

Take listing screenshots from the app itself (load the sample data first). The PWA edition's repository also has screenshots in `assets/screens/`.

## 5. Legal checklist

The in-app Privacy Policy and Terms accurately describe how the file works: no data collection, local storage only, no network access, no notifications while closed, and updates by replacing the file. They're **templates, not legal advice**.

- [ ] Have them reviewed for your country, especially consumer refund rights (for example, the EU and UK 14-day withdrawal rules for digital content) and the liability wording.
- [ ] Make sure your store's refund policy matches `refundDays`.
- [ ] Update `legalUpdated` whenever you change either page (in `src/js/views/legal.js`).

## 6. Before launch: test on real computers

The automated tests run in headless Chromium. Before taking money, spend 20 minutes on real hardware:

- [ ] Windows in Chrome or Edge: unzip, double-click, add data, close, reopen with Wi-Fi off
- [ ] Mac in Chrome, and in Safari if you plan to say Safari works
- [ ] Firefox, if you plan to say Firefox works: also move the file to another folder and note whether the data is still shown
- [ ] Buy your own product through the store and follow `START_HERE.md` exactly

## 7. Releasing updates

1. Make your changes in `src/`, and update `CHANGELOG.md` plus `APP_VERSION` in `src/js/constants.js`.
2. Run `npm run test:e2e`, then `npm run release`.
3. Upload the new ZIP. Tell buyers to back up, then replace their old `JobTrack-Pro.html` with the new one in the same folder with the same name. The file does not update itself.
