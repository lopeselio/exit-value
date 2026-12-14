/**
 * Digital Asset Links: proves to Android that the Exit Value app (the Trusted Web Activity in mobile/) and this
 * site belong together, so the app opens full screen without a browser bar. The fingerprint is the SHA-256 of the
 * app's signing certificate, set as ANDROID_CERT_SHA256 (comma-separate several, e.g. upload + store keys).
 */
export function GET() {
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return Response.json(
    fingerprints.length
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: { namespace: "android_app", package_name: "app.exitvalue.twa", sha256_cert_fingerprints: fingerprints },
          },
        ]
      : [],
  );
}
