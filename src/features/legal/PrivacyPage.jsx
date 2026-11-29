import { Link } from 'react-router-dom';
import LegalPageShell from './LegalPageShell.jsx';

/**
 * Public privacy notice for TYLO ONE.
 * Content is limited to platform behaviour reflected in the product and docs.
 * Certification claims and unverified retention periods are intentionally omitted.
 */
export default function PrivacyPage() {
  return (
    <LegalPageShell title="Privacy" active="privacy">
      <h1 className="legal-page__title">Privacy</h1>
      <p className="legal-page__lede">
        This notice explains how TYLO ONE, operated by Tylo Care Pvt. Ltd., handles information
        when you use the TYLO ONE web application. It is an operational summary for users and
        does not replace a separately issued legal privacy policy if your organisation requires one.
      </p>

      <h2>Who controls the platform</h2>
      <p>
        TYLO ONE is provided by Tylo Care Pvt. Ltd. (also referred to as Tylo Care Private Limited
        in organisational records). The public website is{' '}
        <a href="https://tylocare.com/" target="_blank" rel="noopener noreferrer">tylocare.com</a>.
        Production and QA application hosts are operated for authorised customer use.
      </p>

      <h2>Information we collect and why</h2>
      <ul>
        <li>
          <strong>Account and access data</strong> — email, name, role/permissions, authentication
          tokens, and password change activity needed to sign you in and enforce access control.
        </li>
        <li>
          <strong>Operational data you enter</strong> — module records such as camps, assets,
          documents, finance artefacts, logistics, master data, and Client One programme data,
          according to the features your organisation enables.
        </li>
        <li>
          <strong>Security and audit telemetry</strong> — audit log entries, request metadata
          (such as IP address and user agent where recorded), and system health signals used for
          security, troubleshooting, and accountability.
        </li>
        <li>
          <strong>Support submissions</strong> — name, email, optional phone, subject, description,
          selected module/category, and optional attachments when you use the Support page.
        </li>
        <li>
          <strong>Communications metadata</strong> — outbound notification/email delivery records
          created by the platform Email Centre when notifications are enabled for your tenant.
        </li>
      </ul>

      <h2>Access, permissions and security</h2>
      <p>
        Access inside TYLO ONE is governed by role-based permissions enforced on the server.
        Users only receive the modules and actions granted to their roles. Administrative and
        Super Admin capabilities are restricted. Session access uses short-lived access tokens
        with refresh cookies configured for the application domain model.
      </p>
      <p>
        Uploaded files are stored for authorised use and are not exposed as open static directories;
        file access is mediated through the application programming interfaces (including signed
        download links where applicable).
      </p>
      <p>
        TYLO ONE applies standard application security controls (authentication, authorisation,
        audit logging, transport security in production deployments). This page does <strong>not</strong> claim
        ISO 27001, ISO 27701, SOC 2, HIPAA, or similar certifications.
      </p>

      <h2>Storage, sharing, retention and deletion</h2>
      <ul>
        <li>
          Data is stored in the TYLO ONE application databases and configured object storage used
          by your deployment environment.
        </li>
        <li>
          Data is shared with processors only as required to run the service (for example hosting,
          email delivery via configured SMTP, and maps/autocomplete providers when enabled).
        </li>
        <li>
          Operational soft-archive and retention tooling may exist for administrators. Published
          customer-facing retention periods should be confirmed with Tylo Care / your organisation
          administrator — this notice does not invent fixed legal retention schedules.
        </li>
        <li>
          Requests to correct or delete personal data can be raised through the{' '}
          <Link to="/support">Support</Link> page or your organisation’s Super Admin.
        </li>
      </ul>

      <h2>Your privacy rights and grievances</h2>
      <p>
        Depending on applicable law (including India’s Digital Personal Data Protection Act, 2023,
        where it applies), you may have rights to know what personal data is processed, request
        correction, request erasure, withdraw consent where processing is consent-based, and raise
        a grievance. For platform users, the practical path is:
      </p>
      <ul>
        <li>Ask your organisation Super Admin / Operations Admin for tenant-level changes.</li>
        <li>
          Submit a privacy or security report via <Link to="/support">Support</Link> (category
          “Security or privacy report”).
        </li>
        <li>
          Email platform support at <a href="mailto:support@tylo.systems">support@tylo.systems</a>.
        </li>
      </ul>

      <h2>Cookies, local storage and third-party services</h2>
      <ul>
        <li>
          <strong>Authentication cookies</strong> — an httpOnly refresh cookie may be set under the
          API path to renew sessions.
        </li>
        <li>
          <strong>Local storage</strong> — the browser may store an access token and light UI
          preferences (for example theme or sidebar state).
        </li>
        <li>
          <strong>Third-party services</strong> — when configured by the deployment, the product may
          call maps/geocoding providers and SMTP email providers. Those services process only what
          is required for the feature.
        </li>
      </ul>

      <h2>Contact</h2>
      <p>
        Privacy and security questions: use <Link to="/support">Support</Link> or email{' '}
        <a href="mailto:support@tylo.systems">support@tylo.systems</a>. Commercial enquiries may use{' '}
        <a href="mailto:growth@tylocare.com">growth@tylocare.com</a>.
      </p>

      <p className="legal-page__note">
        Last updated for product release packaging. If your contract or a published Tylo Care privacy
        policy differs, the contractual / published legal document controls. Statements on this page
        that require legal sign-off are listed in the implementation report for management review.
      </p>
    </LegalPageShell>
  );
}
