# Etsy Listing Kit – JobTrack Pro (Single-File Edition)

This file is for the seller. Adapt it to your shop voice and your actual refund and support policy.

## Product type and delivery

Sell this as an **instant digital download: a job application tracker that runs from one HTML file**.

Build the delivery file with:

```bash
npm run release
```

Upload `dist/jobtrack-pro-single-file-v1.0.0.zip` to the listing. It is under 100 KB and contains `JobTrack-Pro.html`, `START_HERE.md` and `LICENSE.md`. Etsy currently permits up to five digital files of up to 20 MB each per listing. See [Etsy's digital-listing help](https://help.etsy.com/hc/en-us/articles/115015628347-How-to-Manage-Your-Digital-Listings).

Etsy buyers cannot download digital purchases in the Etsy mobile app; they need Etsy in a mobile browser or on a computer. Put that reminder in your listing description and buyer note. Source: [Etsy digital-download help](https://help.etsy.com/hc/en-us/articles/115013328108-How-to-Download-a-Digital-Item).

Etsy requires the item to be made, designed, handpicked or sourced by the seller. Confirm your listing complies with the current [Etsy Seller Policy](https://www.etsy.com/legal/sellers) before publishing.

## Suggested title

**Job Application Tracker | Offline Job Search Dashboard | Resume Builder, Interview & Follow-Up Planner | Digital Download for PC & Mac**

Confirm Etsy's current title and tag limits in Seller Help before publishing.

## Suggested description

### Take control of your job search

**JobTrack Pro** is a private job application tracker in a single file. Download it, double-click it, and it opens in your web browser. Nothing to install, no account, no subscription and no internet needed.

Track every application, interview, deadline, follow-up, document and salary expectation in one organised dashboard. Your data stays in your browser on your own computer.

### What you get

- JobTrack Pro as one HTML file that opens with a double-click
- Dashboard with application, interview, offer and follow-up analytics
- Drag-and-drop job pipeline, calendar, interview workspace and follow-up reminders
- Resume builder with twenty print-ready templates (nineteen ATS-friendly one-column designs plus a two-column design) and page-by-page previews that match the printed PDF, plus Word (.docx), PDF and plain-text export
- 8 editable professional email templates
- Salary tracker, company research, career notes, goals and reports
- Backup and restore, CSV exports and printable reports
- Light and dark mode
- A short `START_HERE.md` guide

### Please read before buying

- For **Windows, Mac and Linux computers**. Chrome or Edge is recommended.
- Not for phones or tablets: mobile browsers don't open downloaded HTML files reliably.
- This is not an App Store app and does not install.
- Your data is saved in your browser on your computer. It is not synchronised across devices. Use the built-in backup to move it.

### Digital delivery

Etsy delivers the ZIP file after payment. Digital downloads are not available from the Etsy mobile app; please download through Etsy in a web browser.

### Licence

One personal-use licence per purchase. You may use JobTrack Pro for your own job search. You may not resell, redistribute, sublicense, share, or host it for others. See `LICENSE.md` and the Terms of Use inside the app.

### Support

For help, contact: **[YOUR SUPPORT EMAIL]**

### Refunds

**[STATE YOUR REFUND POLICY HERE. Ensure it matches your Etsy policy and local consumer-law obligations.]**

## Suggested buyer note

> Thank you for purchasing JobTrack Pro. Download the ZIP from Etsy in a web browser (downloads are not available in the Etsy app) and unzip it. Move JobTrack-Pro.html to your Documents folder and double-click it. START_HERE.md explains how your data is saved and how to back it up. For support, contact [YOUR SUPPORT EMAIL].

## Screenshots

Take screenshots from the app with the sample data loaded: dashboard (light), pipeline, resume templates gallery and dashboard (dark).

Add a first image that clearly says: **"DIGITAL DOWNLOAD · ONE FILE · OPENS IN YOUR BROWSER · FOR PC & MAC"**. This reduces avoidable refund requests.

## Pre-publish Etsy checklist

- [ ] Confirm the current Etsy digital-item rules and file limits.
- [ ] Confirm this is your original design and that you have rights to every asset.
- [ ] Fill in `src/js/site-config.js` with your legal seller details, and your name in `LICENSE.md`.
- [ ] Replace the placeholders in this file's listing description, buyer note and refund section.
- [ ] Run `npm run test:e2e`, then `npm run release`.
- [ ] Upload the generated ZIP; confirm Etsy accepts it.
- [ ] Download your own listing from Etsy on a computer and follow `START_HERE.md` exactly.
