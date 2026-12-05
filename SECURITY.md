# Security Policy

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities in a public issue, discussion, pull request or social post.

Use GitHub's **Report a vulnerability** / private vulnerability reporting feature on the Kirani repository. Include:
- affected branch, commit or deployed version;
- affected endpoint, role and tenant context (use synthetic identifiers);
- concise reproduction steps and expected versus actual behavior;
- impact and any safe proof-of-concept;
- suggested mitigation, if known.

Do not include live bearer tokens, passwords, payment credentials, customer/farmer personal data or production database dumps. Redact all evidence before submission.

## Response and remediation

The maintainers will triage reports, confirm affected versions, assess severity, prepare a fix and regression test, and coordinate disclosure after a remediation is available. Emergency credential exposure should be contained immediately by revoking sessions and rotating the affected secret/provider credential.

## Supported development line

The active development line is `feat/phase-1-foundation`; `main` is the release baseline. A passing development CI run is not a production-readiness or security certification.
