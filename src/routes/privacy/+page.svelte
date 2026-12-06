<script>
  import LegalPage from '#lib/components/LegalPage.svelte';
</script>
<svelte:head><title>Privacy Policy · Huddl</title><meta name="description" content="How Huddl handles personal information and Google sign-in data." /></svelte:head>
<LegalPage>
  <h1>Privacy policy</h1>
  <p>Last updated: 6 December 2026</p>
  <p>Huddl is an independently maintained service operated by Sanjay Shashibushan that helps people discover and organize sports and esports events. This policy explains how Huddl handles information when you use the service.</p>
  <h2>1. Information we collect</h2>
  <ul>
    <li>Account information: your email address, account identifier and basic profile information returned by Google sign-in, such as your name and profile picture if provided. Legacy email/password accounts are handled by Supabase Auth.</li>
    <li>Profile information: display name, handle, biography, optional phone number, sports and skill levels, and privacy and notification preferences.</li>
    <li>Activity: events you create or join, event descriptions and locations you enter, membership and join requests, friendships, event chat, ratings, attendance and related notifications.</li>
    <li>Technical information: authentication/session information and operational logs, which may include IP addresses, browser details, request times and error information.</li>
  </ul>
  <h2>2. Google account information</h2>
  <p>Huddl uses Google sign-in to authenticate you, establish or link your account and provide basic profile information. Huddl does not request access to Gmail, Google Drive, contacts or calendars for its current sign-in functionality. Google account information is used to provide and secure Huddl, not sold or used for advertising. Huddl's use of information received from Google APIs follows the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including applicable Limited Use requirements.</p>
  <h2>3. Why we use information</h2>
  <p>We use information to operate accounts, personalize sports discovery, organize games, coordinate participation and chat, calculate player statistics, deliver notifications, troubleshoot issues, protect accounts and investigate misuse. We use email for account-related communications such as legacy password recovery.</p>
  <h2>4. Who can see your information</h2>
  <p>Signed-in users may see your display name, handle, biography, sports preferences and player statistics. Public events are discoverable by signed-in users. Private events can show limited previews; their restricted details and participant identities are intended for authorized users. Event chat is intended for event members. Optional phone information is restricted according to your contact visibility settings. Other users may retain information you share with them, including through screenshots.</p>
  <h2>5. Service providers and disclosure</h2>
  <p>Huddl uses Supabase for authentication, database and realtime services; Vercel for hosting; Google for sign-in and web fonts; and Brevo for transactional authentication email. These providers process information needed to deliver their services, potentially in countries other than your own. Information may also be disclosed where required by law or necessary to protect users and investigate abuse. Huddl does not sell personal information.</p>
  <h2>6. Sessions and local storage</h2>
  <p>Huddl uses cookies or browser storage as needed to maintain authentication sessions and support sign-in and recovery. You can sign out and clear browser storage; doing so does not delete your account or server-side records.</p>
  <h2>7. Retention, security and your choices</h2>
  <p>Account and activity information is retained as needed to operate Huddl. You can edit profile information and privacy and notification preferences in the app. You may request access, correction or deletion of your personal information, or raise a privacy grievance, through Huddl's support contact. We may need to verify your identity and retain limited records for legitimate security, legal or backup purposes. Shared event records may require deletion or de-identification rather than immediate removal of every copy. Revoking Google access does not itself delete Huddl data.</p>
  <p>Huddl uses HTTPS, authentication and database access controls to protect information. No online service can guarantee absolute security.</p>
  <h2>8. Age and changes</h2>
  <p>Huddl's initial release is intended for adults aged 18 or older. If we learn that a minor has supplied personal information, we will review the account and appropriate removal steps. We may update this policy as the service changes and will update the date above.</p>
  <h2>9. Contact</h2>
  <p>For privacy questions, data requests or account deletion, email the Huddl maintainer at <a href="mailto:sanjayshashibushan@gmail.com">sanjayshashibushan@gmail.com</a>. Do not post passwords, access tokens or personal data in public issue trackers.</p>
  <p><a href="/terms">Read the terms of service.</a></p>
</LegalPage>
