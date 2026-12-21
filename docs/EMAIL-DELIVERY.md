# Authentication email delivery

The requested sender is **schooloftad@gmail.com**, with display name **Headwaters Chess Club**. This is a configuration target, not a claim that delivery has been enabled or tested.

## Use the built-in SMTP setting

Firebase's [account-management email documentation](https://firebase.google.com/docs/auth/customize-auth-emails) supports custom SMTP in **Authentication → Templates → SMTP settings**. Configuring delivery there preserves the existing native verification and password-reset SDK calls in `src/cloud.js`.

| Setting | Planned value |
| --- | --- |
| Sender address | schooloftad@gmail.com |
| SMTP username | schooloftad@gmail.com |
| SMTP host | smtp.gmail.com |
| SMTP port / security | 465 / SSL, or 587 / STARTTLS |
| SMTP password | Account-owner-supplied Google app password, entered privately in Firebase |
| Sender display name | Headwaters Chess Club |
| Reply-to | schooloftad@gmail.com |
| Verification subject | Verify your Headwaters Chess Club email |

Use the Gmail account that actually authenticates the SMTP connection. A reply-to setting alone does not change the From address. Do not try to verify ownership of `gmail.com` through the custom-domain DNS workflow.

Google documents Gmail's [SMTP host and ports](https://developers.google.com/workspace/gmail/imap/imap-smtp) and [app-password requirements](https://support.google.com/accounts/answer/185833). An app password requires the account's eligible 2-Step Verification setup. The account owner must create and enter any new credential through the secure account/settings flow. Do not put a password, app password, authorization code or access token in this repository, browser app config, logs or chat.

Verification mail uses one project-level template for administrators and ordinary email/password users. Verifying an address does not itself grant an administrator role. Phone sign-in uses SMS rather than an email verification message.

## Before claiming success

1. Inspect the project's actual Authentication settings and confirm SMTP is available. Do not change billing, upgrade services or replace an existing delivery configuration just to match an assumed setup.
2. Configure the authenticated Gmail sender, template name and subject in the project settings. Do not report the planned sender as active until the console confirms the saved configuration.
3. Send a genuine Firebase verification message for an authorized test account. A manually composed Gmail message tests a different delivery path.
4. Inspect receipt in the intended inbox, its Spam/Junk folder and, for BSU mail, any campus quarantine. Record the actual From address and SPF/DKIM/DMARC results without exposing the private verification URL/code. Inbox placement at one destination does not establish delivery to all providers.
5. Complete the link for that test account and confirm Firebase marks its email as verified, then verify that pending membership still requires administrator approval.
6. Test resend and password reset separately if those flows are enabled. Delete only test accounts explicitly approved for removal.

`public/firebase-config.js` currently remains null. Public Hosting publication does not configure Authentication, SMTP, membership services or administrator claims. Do not claim a signup or mail-delivery test passed while those services are disconnected.

## Console inspection — December 21, 2026

Authentication was initialized to expose its settings; no sign-in provider was enabled during this inspection. The project’s verification template still showed `noreply@hwchess-ad447.firebaseapp.com`. Native SMTP settings are available on the current Spark project. The requested Gmail sender, host, port 465 and SSL mode were prepared in the form, but no app password was entered and the SMTP form was not saved. Authentication, web-app configuration and membership/backend activation still require completion before an end-to-end signup test. No verification email was sent and no inbox or junk result is claimed.

The earlier DC Central investigation found Microsoft quarantine despite SPF/DKIM passes and an authentication-alignment failure; retrieved history did not establish a successfully deployed Gmail sender change. Copy actual working settings only after inspecting them, not from that assumption.
