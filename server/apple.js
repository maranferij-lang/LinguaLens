// Verification of App Store signed data (StoreKit 2 transactions and server notifications).
// The app cannot be trusted to say "I am Pro": a jailbroken phone can say anything.
// Apple signs every transaction, and here we check that signature:
//   JWS (ES256) -> leaf certificate -> Apple intermediate -> Apple Root CA G3 (pinned).
const { X509Certificate, verify } = require('crypto');
const env = require('./env');

const APPLE_ROOT_G3 =
  '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';
// Marker extensions: the leaf is meant for App Store receipts (1.2.840.113635.100.6.11.1),
// the intermediate is Apple WWDR (1.2.840.113635.100.6.2.1). Without this check any
// developer certificate issued by Apple would be accepted.
const OID_LEAF = Buffer.from('060a2a864886f76364060b01', 'hex');
const OID_WWDR = Buffer.from('060a2a864886f76364060201', 'hex');

const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

// root is a parameter only so that tests can use their own certificate authority
function verifyJws(jws, root = APPLE_ROOT_G3) {
  const parts = String(jws || '').split('.');
  if (parts.length !== 3) throw new Error('bad jws');
  const header = decode(parts[0]);
  const payload = decode(parts[1]);
  if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) throw new Error('bad jws header');

  const [leaf, mid, top] = header.x5c.map((c) => new X509Certificate(Buffer.from(c, 'base64')));
  if (top.fingerprint256 !== root) throw new Error('untrusted root');
  const at = new Date(payload.signedDate || Date.now());
  for (const c of [leaf, mid, top]) {
    if (at < new Date(c.validFrom) || at > new Date(c.validTo)) throw new Error('certificate out of date');
  }
  if (!mid.ca || !mid.checkIssued(top) || !mid.verify(top.publicKey)) throw new Error('bad intermediate');
  if (!leaf.checkIssued(mid) || !leaf.verify(mid.publicKey)) throw new Error('bad leaf');
  if (!leaf.raw.includes(OID_LEAF) || !mid.raw.includes(OID_WWDR)) throw new Error('wrong certificate purpose');

  const ok = verify(
    'sha256',
    Buffer.from(parts[0] + '.' + parts[1]),
    { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' },
    Buffer.from(parts[2], 'base64url')
  );
  if (!ok) throw new Error('bad signature');
  return payload;
}

function verifyTransaction(jws, root) {
  const p = verifyJws(jws, root);
  if (p.bundleId !== env.APPLE_BUNDLE_ID) throw new Error('foreign bundle');
  if (!p.originalTransactionId || !p.expiresDate) throw new Error('not a subscription');
  return {
    id: String(p.originalTransactionId),
    productId: String(p.productId),
    boughtAt: Number(p.purchaseDate) || 0, // start of the paid period
    until: p.revocationDate ? 0 : Number(p.expiresDate),
    trial: p.offerDiscountType === 'FREE_TRIAL',
    signedAt: Number(p.signedDate) || 0,
    // Sandbox is accepted on purpose: App Review and TestFlight buy in the sandbox
    // with the very same production build.
    env: String(p.environment || ''),
  };
}

module.exports = { verifyJws, verifyTransaction };
