# Private compliance document upload contract

## Security boundary

The upload service is a server-side orchestration contract, not a public upload endpoint and not a configured cloud integration. It is deliberately dependency-injected so a production object-storage adapter and malware-scanner adapter can be supplied without coupling the domain workflow to a vendor. If any dependency is absent, the service reports unavailable and fails closed.

## Upload sequence

1. Require authenticated tenant and owner identifiers from the server request context; callers must never supply or override these identities.
2. Validate a safe filename, a 1–10 MB byte buffer, an allow-listed MIME type and its file signature (PDF, JPEG or PNG).
3. Generate the object identifier and SHA-256 on the server.
4. Upload bytes to a private quarantine key using the storage adapter.
5. Ask the trusted server-configured scanner adapter to scan that quarantined object. Only a CLEAN verdict bound to the exact quarantine object key and server-computed SHA-256 is accepted; INFECTED, FAILED, missing, unknown or mismatched attestations are rejected.
6. Promote the clean object to a private, non-public key, then attempt to remove the quarantine copy.
7. Insert the CLEAN registry row only after promotion succeeds. The registry records provider, private object key, owner, metadata, digest and scan timestamp.
8. On scan, promotion or registry failure, attempt to delete both quarantine and promoted objects. The quarantine copy is also deleted after successful promotion. Storage lifecycle policy must also expire abandoned quarantine objects because cleanup can fail during provider outages.

## Adapter contracts

- Storage adapter: uploadQuarantine({key, body, contentType, metadata}) -> {key}, promotePrivate({sourceKey, destinationKey, contentType}) -> {key}, and deleteObject({key}).
- Scanner adapter: scanPrivateObject({key, sha256, sizeBytes, contentType}) -> {status: CLEAN | INFECTED | FAILED, key, sha256}; `key` and `sha256` must exactly match the requested quarantine key and server-computed digest.
- Provider identifier is configured by the composition root and persisted with the registry record. Credentials and adapter construction are intentionally outside this domain module.

The adapters must use private buckets/containers, server-side credentials, encryption at rest, TLS in transit, least-privilege IAM, and an authenticated scanner integration. The scanner must read the exact quarantined object and verify the supplied digest; it must not trust a client-provided scan status.

## Current limitations

- No HTTP multipart upload route is enabled. The current API JSON parser is intentionally not bypassed.
- No cloud storage provider, malware scanner, signed retrieval, retention/deletion worker or provider secrets are configured by this change.
- This implementation establishes a testable orchestration boundary. Mock-adapter tests prove application sequencing and fail-closed behavior only; they are not evidence of a live provider integration.
- Do not enable farmer upload UI or expose object keys/URLs until a real adapter is configured, retrieval is tenant/owner-authorized, and retention/deletion plus operational monitoring are implemented.
