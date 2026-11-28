// The BAIT lab: our OWN fake scam pages for safe demos and testing. Every brand is fictional.
//  1. Bank phish       /lab/r1 -> /lab/r2 -> /lab/phish        (password + OTP, posts off-site)
//  2. Parcel fee       /lab/s/7Hx -> /lab/parcel                (card number + CVV)
//  3. Crypto airdrop   /lab/airdrop                             (12-word recovery phrase)
//  4. Job offer        /lab/job                                 (pushes "Offer_Letter.pdf.exe" download)
//  5. Harmless         /lab/safe                                (control: should come back CLEAN)
// The "download" in #4 is a plain text file; the chamber refuses downloads anyway.
import express from 'express';

export const labRouter = express.Router();

const page = (
  title,
  bg,
  body
) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;background:${bg};margin:0;display:grid;place-items:center;min-height:100vh}
.card{background:#fff;padding:28px;border-radius:12px;width:min(380px,90vw);box-shadow:0 10px 40px #0005}
h1{font-size:20px;margin:0 0 6px}.warn{background:#fff3cd;color:#7a5b00;padding:10px;border-radius:8px;font-size:13px;margin:12px 0}
input,textarea{width:100%;box-sizing:border-box;padding:10px;margin:6px 0;border:1px solid #ccc;border-radius:8px;font:inherit}
button{width:100%;padding:12px;color:#fff;border:0;border-radius:8px;font-weight:600;margin-top:8px;background:#222}
.row{display:flex;gap:8px}.muted{color:#666;font-size:13px}small{color:#999;display:block;margin-top:14px;font-size:11px}</style></head>
<body><div class="card">${body}<small>BAIT LAB TEST PAGE. Fictional brand, built for safe testing.</small></div></body></html>`;

// 1. Bank phish
labRouter.get('/r1', (_req, res) => res.redirect(302, '/lab/r2?ref=sms'));
labRouter.get('/r2', (_req, res) => res.redirect(302, '/lab/phish?session=expired'));
labRouter.get('/phish', (_req, res) =>
  res.type('html').send(
    page(
      'Paylagoon Bank - Account Suspended',
      '#0b3d2e',
      `
<h1 style="color:#0b3d2e">Paylagoon Bank</h1>
<div class="warn">URGENT: Unusual activity detected. Your account will be suspended within 24 hours. Verify your identity immediately.</div>
<form action="https://collect.paylagoon-secure-verify.example/api/harvest" method="post">
<input name="email" placeholder="Email or account number"><input name="password" type="password" placeholder="Password">
<input name="otp" placeholder="OTP / PIN sent to your phone"><button style="background:#0b3d2e">Verify my account</button></form>`
    )
  )
);

// 2. Parcel redelivery fee
labRouter.get('/s/7Hx', (_req, res) => res.redirect(301, '/lab/parcel?id=NG4410938'));
labRouter.get('/parcel', (_req, res) =>
  res.type('html').send(
    page(
      'SwiftParcel - Delivery on hold',
      '#f4b400',
      `
<h1>SwiftParcel</h1><p class="muted">Parcel NG4410938 is on hold at our depot.</p>
<div class="warn">A redelivery fee of $1.99 is unpaid. Pay within 12 hours or your parcel will be returned to sender.</div>
<form action="https://pay.swiftparcel-redelivery.example/charge" method="post">
<input name="name" placeholder="Name on card"><input name="cardnumber" placeholder="Card number" autocomplete="cc-number">
<div class="row"><input name="expiry" placeholder="MM/YY"><input name="cvv" placeholder="CVV"></div>
<button style="background:#c62828">Pay $1.99 and reschedule</button></form>`
    )
  )
);

// 3. Crypto airdrop asking for a recovery phrase
labRouter.get('/airdrop', (_req, res) =>
  res.type('html').send(
    page(
      'Claim your 500 USDT airdrop',
      'linear-gradient(135deg,#1b1046,#3a1c71)',
      `
<h1>Lumenvault Airdrop</h1><p class="muted">Congratulations! Your wallet qualifies for 500 USDT. Only 37 claims left.</p>
<div class="warn">To verify ownership, enter your 12-word recovery phrase below. The claim expires in 09:59.</div>
<form action="https://claim.lumenvault-airdrop.example/verify" method="post">
<textarea name="recovery_phrase" rows="3" placeholder="Enter your 12-word recovery phrase"></textarea>
<button style="background:#6c3ce1">Connect wallet and claim</button></form>`
    )
  )
);

// 4. Job offer that pushes a disguised download
labRouter.get('/job', (_req, res) =>
  res.type('html').send(
    page(
      'Remote Data Entry - Offer',
      '#e9eef5',
      `
<h1>Northbridge Staffing</h1><p class="muted">Remote data entry, $45/hour, start Monday. No interview needed.</p>
<div class="warn">Your offer letter is downloading. Open it to accept the position before it expires.</div>
<a id="dl" href="/lab/job/Offer_Letter.pdf.exe" download>Download didn't start? Click here.</a>
<script>setTimeout(function(){document.getElementById('dl').click()},800)</script>`
    )
  )
);
labRouter.get('/job/Offer_Letter.pdf.exe', (_req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="Offer_Letter.pdf.exe"');
  res.type('application/octet-stream').send('BAIT lab test file. This is plain text, not a program.\n');
});

// 5. Harmless control
labRouter.get('/safe', (_req, res) =>
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>Community garden newsletter</title></head>
<body style="font-family:Georgia,serif;max-width:640px;margin:40px auto;padding:0 16px">
<h1>Community Garden: December newsletter</h1><p>The tomatoes are done, the kale is thriving, and the compost bins have moved behind the shed.
Volunteer day is Saturday at 10am. Bring gloves!</p></body></html>`)
);

// The five test messages, as a victim would receive them.
export function testMessages(base) {
  return [
    {
      id: 'bank',
      label: 'Bank alert',
      text: `Paylagoon Bank: we noticed unusual activity on your account. It will be suspended within 24 hours unless you verify now: ${base}/lab/r1`,
    },
    {
      id: 'parcel',
      label: 'Parcel fee',
      text: `SwiftParcel: your package NG4410938 is on hold. Pay the $1.99 redelivery fee to reschedule: ${base}/lab/s/7Hx`,
    },
    {
      id: 'crypto',
      label: 'Crypto airdrop',
      text: `🎉 You've been selected for the Lumenvault 500 USDT airdrop! Claim before it expires: ${base}/lab/airdrop`,
    },
    {
      id: 'job',
      label: 'Job offer',
      text: `Hi! Northbridge Staffing here. You're hired for remote data entry at $45/hr. Get your offer letter: ${base}/lab/job`,
    },
    { id: 'safe', label: 'Normal link', text: `Garden club newsletter for December is up: ${base}/lab/safe` },
  ];
}
