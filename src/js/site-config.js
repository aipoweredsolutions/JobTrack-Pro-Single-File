/*
 * JobTrack Pro – seller settings.
 * ------------------------------------------------------------------
 * This is the ONLY file you need to edit before selling.
 * After editing, run:  npm run build   (rebuilds JobTrack-Pro.html)
 *
 * Every field is optional, but paid Etsy releases require seller identity, support and legal details.
 *  - no supportEmail -> contact lines are hidden
 */
window.JOBTRACK_SITE = {
  productName: 'JobTrack Pro',

  // Your business details, shown on the in-app Privacy and Terms pages and in Settings.
  sellerName: '',            // e.g. 'Acme Digital Ltd'
  sellerCountry: '',         // governing law for the Terms, e.g. 'England and Wales'
  supportEmail: '',          // e.g. 'support@acme.example'

  // Refund period used only in the Terms. Set the actual Etsy policy to match.
  refundDays: 14,

  // Date the Privacy and Terms pages were last updated.
  legalUpdated: '2026-12-05',
};
