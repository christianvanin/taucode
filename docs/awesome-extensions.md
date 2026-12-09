# Submitting to the Awesome TauCode Extensions Registry

The **Awesome TauCode Extensions Registry** (`awesome-extensions.json`) is the official curated directory of community extensions displayed directly inside **TauCode IDE** (`Settings → Extensions → Awesome`).

To ensure a safe, reliable, and high-quality experience for all TauCode users, every submitted extension must undergo a review process and strictly comply with the security, stability, and packaging standards outlined below.

---

## 1. Mandatory Security & Quality Requirements

Submissions that violate any of the following criteria will be **rejected immediately** (and previously approved extensions found in violation will be removed without prior notice):

### Security & Integrity
- **Zero Malware or Harmful Code**: Extensions must not contain viruses, trojans, worms, ransomware, spyware, cryptominers, backdoors, or any form of malicious payload.
- **No Phishing or Social Engineering**: Extensions must not impersonate official services, display deceptive login prompts, harvest user credentials/API keys, or redirect users to phishing domains.
- **No Unauthorized Data Exfiltration**: Extensions must not silently collect, transmit, or sell user source code, environment variables, tokens, or personal files to external servers without explicit user consent and clear disclosure.
- **Transparent & Inspectable Code**: Source repositories must be public and inspectable. Obfuscated binaries or unexplained pre-compiled executables without verifiable source code are not permitted.

### Stability, Compatibility & Usability
- **Bug-Free Core Experience**: Extensions must be thoroughly tested before submission and must not introduce crashes, infinite loops, memory leaks, UI freezes, or blocking errors during normal IDE usage.
- **Valid Manifest & CSP Compliance**:
  - The repository root must contain a valid `taucode-extension.json` manifest with a unique `id` (`publisher.extension-name`), accurate `version` (SemVer), `author`, `description`, and `icon` assets.
  - All webviews/overlays must comply with TauCode's Content Security Policy (`script-src 'self' 'wasm-unsafe-eval'` — external `.js` files only, no inline `<script>` blocks).
  - Run the automated validator with zero errors before submitting:
    ```bash
    python builtin-skills/extension-builder/scripts/validate_extension.py <extension-dir>
    ```
- **Clean Lifecycle**: Disabling or uninstalling the extension must cleanly revert any injected CSS variables, background overlays, or registered assets without leaving broken state.

---

## 2. How to Submit a Request

To request inclusion in `awesome-extensions.json`:

1. **Host your extension** in a public GitHub repository with `taucode-extension.json` at the root (or in a clean top-level folder) and clear installation/usage instructions in a `README.md`.
2. **Submit a Pull Request** to the `christianvanin/taucode` repository adding your entry to [`awesome-extensions.json`](../awesome-extensions.json), **or** open a submission request on GitHub Issues / the official community subreddit **[r/taucode](https://www.reddit.com/r/taucode/)**.

### Required JSON Entry Format

```json
{
  "id": "publisher.extension-name",
  "name": "Extension Display Name",
  "description": "Concise, accurate description of what the extension does.",
  "author": "your-github-handle",
  "version": "1.0.0",
  "repoUrl": "https://github.com/your-username/your-extension-repo",
  "homepage": "https://github.com/your-username/your-extension-repo",
  "tags": ["category", "feature"]
}
```

### Submission Checklist
- [ ] Unique `id` matching `taucode-extension.json`
- [ ] `validate_extension.py` passes with `0` errors
- [ ] Tested on a clean TauCode installation (install, enable, use, disable, uninstall)
- [ ] No malware, tracking, phishing, or blocking bugs
- [ ] Clear open-source license specified in the repository

---

## 3. Review & Maintenance Policy

- **Manual Review**: Every submission is reviewed for code safety, manifest validity, and functional quality before being merged into `awesome-extensions.json`.
- **Ongoing Maintenance**: Maintainers are expected to address reported critical bugs or security issues promptly. Extensions that become unmaintained, broken on current TauCode versions, or compromised may be delisted until resolved.
