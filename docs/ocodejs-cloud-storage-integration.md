# OCODEJS Cloud Storage integration

## Service identity

- Public storage site: https://storage.ocodejs.studio
- Restricted CI hostname: https://storage-ci.ocodejs.studio
- Cloudflare Worker: `ocodejs-cloud-storage`
- R2 bucket: `ocodejs-cloud-storage`
- Worker bindings include R2 `MEDIA` and D1 metadata/quota storage.
- The service is used by HC.Clip / Telegram media ingestion.

This is an external Cloudflare service, not a Sanddesk-OS repository. The Control Center registers it as a separate **Cloud Storage** workspace and links to the existing service. It does not copy the Worker source, move objects, or combine databases.

## Control Center scope

- Link to the public storage homepage and library.
- Link to read-only health and quota endpoints.
- Document the restricted CI hostname without exposing its secret.
- Treat displayed audit values as a dated snapshot, not live monitoring.
- Do not expose API keys, secret values, upload, delete, or key-management actions through the Control Center.

## Audit snapshot — 2026-12-21

The public health endpoint returned `ok: true`. The public quota endpoint reported a configured limit of 2 TB and approximately 870.9 MB used. The public file catalog returned 147 records, while the homepage displayed 2 MP4 videos. The remaining records were reported with `application/octet-stream` in the inspected sample.

These values may change. Re-query the service before using them for operational decisions.

## Security findings to resolve in the storage service

1. Protect `POST /api/upload` with a dedicated authenticated client credential or signed upload flow.
2. Rotate the MTProto synchronization credential that was found embedded in the deployed Worker source, then move it to a Cloudflare secret binding. Do not copy the old value into this repository.
3. Review public metadata exposure from `GET /api/files`; minimize Telegram source identifiers in public responses.
4. Normalize and validate MIME types during ingestion so video assets are classified correctly.
5. Keep `storage-ci.ocodejs.studio` restricted; do not place its secret in frontend code or documentation.

## Change boundary

This integration changes only Sanddesk-OS's Control Center and documentation. It does not modify the Cloudflare Worker, DNS records, R2 objects, D1 rows, API keys, or HC.Clip data. Production deployment and PR merge require separate approval.
