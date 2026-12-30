# Security policy

## Supported scope

The current GitHub Pages release is a static educational/research workspace. It does not have a server, API key, user authentication, payment processing, brokerage integration, or a private database. Built-in quotes are illustrative, not live market data.

## Reporting

Please report suspected vulnerabilities privately to the repository maintainer through GitHub's **Security > Advisories > Report a vulnerability** feature if enabled. If it is unavailable, use an established private contact channel to reach the maintainer. Do not open a public issue containing exploit details, credentials, portfolio information or personal information. Include the affected URL, expected/observed behavior, and a minimal non-destructive reproduction without sensitive data.

## Safeguards

- Strict meta Content Security Policy on both HTML pages, with exact SHA-384 script allowlists, no outbound connections, no inline scripts, no plugin objects, no frames, and no form submissions.
- SHA-384 Subresource Integrity and content-versioned URLs for every executable script and stylesheet.
- No external JS packages, tracking scripts or API credentials. All user input is rendered with text-safe DOM APIs.
- CSV input accepts at most 100 KB, known symbols, validated finite prices and volumes; malformed and duplicate rows are rejected.
- Persisted records are size-limited, reconstructed from allowed fields and bounded; invalid records are ignored. Portfolio data remains in unencrypted local storage on this shared origin. Avoid confidential data; clear it using Learn & sources > Privacy controls.
- Client-side frame detection prevents application initialization inside frames when JavaScript runs. This is defense in depth, not a substitute for a response-header frame-ancestors policy.
- Read-only CI with pinned checkout action, no saved checkout credentials, automated syntax, input and integrity checks, and weekly action update checks. A separate pinned CodeQL workflow is configured to scan JavaScript and upload security results using narrowly scoped security-events permission.
- A main-push, scheduled, and manual deployed-site audit checks HTTPS resources, CSP, integrity and reports missing response headers.

## Reproducing checks

Run from repository root:

    python3 scripts/security_audit.py
    node --test tests/*.test.cjs

After editing JavaScript or CSS, refresh the hashes and test before committing:

    python3 scripts/security_audit.py --refresh-integrity

For the public site:

    python3 scripts/security_audit.py --live

The audit is a regression baseline, not a complete penetration test or certification. Its credential patterns are heuristic and cover current tracked content only, not all history.

## Hosting boundaries and remaining work

GitHub Pages owns server response behavior. A meta CSP cannot enforce frame-ancestors, HSTS, X-Frame-Options, Permissions-Policy or other response-only headers. Review the scheduled audit and GitHub Pages HTTPS setting. Use a dedicated origin with configurable response headers for sensitive production workloads, and do not share the origin with unrelated projects. Before adding authentication, APIs, payments, or trading, design and independently test server-side authorization, secrets storage, session protections, validation, logging, and rate limiting.

Repository maintainers should enable 2FA, private vulnerability reporting, available secret scanning/push protection and a protected main branch requiring the Security and static site CI check. These settings are not applied by source files alone.
