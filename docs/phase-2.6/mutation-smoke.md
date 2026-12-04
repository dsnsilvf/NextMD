# Mutation smoke (security guards)

| mutant | result |
|---|---|
| broker: grant check removed (deny-by-default) | KILLED (tests failed) |
| protocol: sequence replay check removed | KILLED (tests failed) |
| resources: private-address block removed | KILLED (tests failed) |
| resources: credentials-in-URL check removed | KILLED (tests failed) |
| NextMDView: untrusted-in-realm refusal removed | KILLED (tests failed) |
| iframe sandbox: allow-same-origin added | KILLED (tests failed) |
| CSP: connect-src 'none' replaced by * | KILLED (tests failed) |

Survived: 0/7
