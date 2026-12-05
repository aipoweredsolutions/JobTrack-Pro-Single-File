// Privacy Policy and Terms of Use, shown inside the single file (there are no separate pages).
import { esc } from '../util.js';
import { pageHeader } from '../ui.js';

const C = () => window.JOBTRACK_SITE || {};
const seller = () => (C().sellerName ? esc(C().sellerName) : `the seller of this copy of ${esc(C().productName || 'JobTrack Pro')}`);
const country = () => (C().sellerCountry ? esc(C().sellerCountry) : 'the country where the seller is established');
const contact = () => (C().supportEmail
  ? `<a href="mailto:${esc(C().supportEmail)}">${esc(C().supportEmail)}</a>`
  : 'the contact details provided where you got JobTrack Pro');
function updated() {
  const d = C().legalUpdated ? new Date(`${C().legalUpdated}T00:00:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'not set';
}
function refund() {
  const days = Number(C().refundDays) || 0;
  return days
    ? `If you are not satisfied, you can request a full refund within ${days} days of purchase${C().supportEmail ? ` by emailing ${esc(C().supportEmail)}` : ' through the store where you bought the App'}. This does not affect any other rights you have under the law of your country.`
    : 'Refunds are handled under the policy of the store where you bought the App and any rights you have under the law of your country.';
}
const doc = (body) => `<article class="card legal-doc">${body}</article>`;

export const privacy = {
  title: 'Privacy Policy',
  render: () => `${pageHeader('Privacy Policy', `Last updated: ${updated()}`)}${doc(`
    <h2>The short version</h2>
    <p>JobTrack Pro does not collect, transmit, sell or share your personal information. It is a single file that runs in your web browser on your own computer. Everything you enter stays in that browser on that device. We cannot see it.</p>
    <h2>Who we are</h2>
    <p>JobTrack Pro is provided by ${seller()}. You can contact us at ${contact()}.</p>
    <h2>What the app stores, and where</h2>
    <p>The information you enter (applications, interviews, follow-ups, contacts, notes, resumes, documents you choose to attach, and your settings) is saved using your browser's built-in storage (IndexedDB and local storage) on the device you are using. It is not saved inside the HTML file itself.</p>
    <ul>
      <li>This data is never sent to us or to any third party.</li>
      <li>It is not synchronised between devices or browsers.</li>
      <li>It may include personal information about other people, such as recruiters or interviewers, that you choose to record. You are responsible for handling that information appropriately.</li>
    </ul>
    <h2>What we do not do</h2>
    <ul>
      <li>No account or sign-up.</li>
      <li>No analytics, tracking pixels, advertising or cookies.</li>
      <li>No third-party scripts, fonts or content. The file blocks all requests to other websites.</li>
    </ul>
    <h2>Purchases</h2>
    <p>If you buy JobTrack Pro, the payment is handled by the store or payment provider you buy from. They process your name, email address and payment details under their own privacy policy. We receive only what is needed to provide your purchase and support.</p>
    <h2>Your control over your data</h2>
    <ul>
      <li><b>Access and export:</b> download a complete backup (JSON) or your applications (CSV) from Settings at any time.</li>
      <li><b>Deletion:</b> use Settings &gt; Delete all my data, or clear your browser's stored site data.</li>
      <li><b>Backups:</b> backup files you download are stored wherever you save them. Keep them somewhere safe, as they contain your information.</li>
    </ul>
    <h2>Notifications</h2>
    <p>If you turn on notifications, your browser shows them locally while the app is open. No notification service or server is involved.</p>
    <h2>Children</h2>
    <p>JobTrack Pro is intended for people who are old enough to look for work in their country. It does not knowingly collect information from anyone, including children.</p>
    <h2>Changes</h2>
    <p>If this policy changes, we will update the date at the top of this page.</p>
    <p class="muted small">See also the <a href="#/terms">Terms of Use</a>.</p>`)}`,
};

export const terms = {
  title: 'Terms of Use',
  render: () => `${pageHeader('Terms of Use and Licence', `Last updated: ${updated()}`)}${doc(`
    <p>These terms are an agreement between you and ${seller()} ("we", "us") about your use of JobTrack Pro (the "App"). By buying, opening or using the App you agree to them.</p>
    <h2>1. Licence</h2>
    <p>When you buy the App, we grant you a personal, non-exclusive, non-transferable licence to use it for your own job search on any devices you personally own or use.</p>
    <p>You may not resell, redistribute, sublicense, rent or publish the App file or its source, or offer it as a hosted service to others, without our written permission.</p>
    <h2>2. Your data</h2>
    <p>The App stores everything you enter locally in your browser on your device. We do not receive, store or back up your data, so we cannot recover it for you. You are responsible for keeping backups using the App's export feature. See our <a href="#/privacy">Privacy Policy</a>.</p>
    <p>Your data may be lost if you clear your browser's stored data, use a private browsing window, reset or lose your device, or if your browser removes stored data. In some browsers, moving or renaming the App file, or opening it in a different browser, shows an empty App because the data belongs to the original location and browser. Restore a backup to bring it back.</p>
    <h2>3. Reminders and notifications</h2>
    <p>Reminders are shown inside the App. The App cannot send notifications while it is closed. Do not rely on the App as your only reminder for important deadlines or interviews.</p>
    <h2>4. Updates</h2>
    <p>The App does not update itself. If we release a new version, replace the old file with the new one in the same folder. Your stored data is not changed by replacing the file, but take a backup first.</p>
    <h2>5. Refunds</h2>
    <p>${refund()}</p>
    <h2>6. No warranty</h2>
    <p>The App is provided "as is". To the fullest extent permitted by law, we make no warranties that it will be error-free, uninterrupted, or that it will help you find employment. Nothing in these terms limits any rights you have as a consumer that cannot be limited by law.</p>
    <h2>7. Limitation of liability</h2>
    <p>To the fullest extent permitted by law, we are not liable for any loss of data, lost opportunities, or indirect or consequential loss arising from your use of the App. Our total liability to you is limited to the amount you paid for the App. Nothing in these terms excludes liability that cannot be excluded by law, such as liability for death or personal injury caused by negligence, or for fraud.</p>
    <h2>8. Acceptable use</h2>
    <p>You agree to use the App lawfully, including any personal information about other people that you choose to record in it.</p>
    <h2>9. Governing law</h2>
    <p>These terms are governed by the law of ${country()}. If you are a consumer, you also keep the protection of the mandatory laws of the country where you live.</p>
    <h2>10. Contact</h2>
    <p>Questions about these terms: ${contact()}.</p>`)}`,
};
