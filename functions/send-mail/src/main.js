// Environment variables (Appwrite -> Functions -> send-mail -> Settings):
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  (required)
//   SMTP_FROM   (optional, default = SMTP_USER)
//   ALLOWED_TO  (optional, comma separated list of emails that may receive mail)

export default async ({ req, res, log, error }) => {
  // Only logged-in users (the owner) may call this function.
  if (!req.headers['x-appwrite-user-id']) {
    return res.json({ ok: false, error: 'Unauthorized' }, 401);
  }

  let b;
  try {
    b = req.bodyJson || JSON.parse(req.bodyText || req.body || '{}');
  } catch (e) {
    return res.json({ ok: false, error: 'Invalid JSON' }, 400);
  }

  const to = String(b.to || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    return res.json({ ok: false, error: 'Invalid recipient' }, 400);
  }

  const allowed = (process.env.ALLOWED_TO || '')
    .split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (allowed.length && !allowed.includes(to.toLowerCase())) {
    return res.json({ ok: false, error: 'Recipient not allowed' }, 403);
  }

  let nodemailer;
  try {
    nodemailer = (await import('nodemailer')).default;
  } catch (e) {
    return res.json({ ok: false, error: 'nodemailer import failed: ' + (e.message || e) }, 500);
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return res.json({ ok: false, error: 'SMTP not configured' }, 500);
  }
  const port = Number(SMTP_PORT || 465);

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  const mail = {
    from: process.env.SMTP_FROM || SMTP_USER,
    to,
    subject: String(b.subject || 'Function Sheet').slice(0, 200),
    text: String(b.text || ''),
  };
  if (b.html) mail.html = String(b.html);
  if (b.pdf) {
    mail.attachments = [{
      filename: String(b.filename || 'function-sheet.pdf').replace(/[^\w.\- ]+/g, '_'),
      content: Buffer.from(String(b.pdf), 'base64'),
      contentType: 'application/pdf',
    }];
  }

  try {
    const info = await transporter.sendMail(mail);
    log('sent ' + info.messageId);
    return res.json({ ok: true, accepted: info.accepted, messageId: info.messageId });
  } catch (e) {
    error(String(e));
    return res.json({ ok: false, error: 'Send failed: ' + (e.message || e) }, 502);
  }
};
