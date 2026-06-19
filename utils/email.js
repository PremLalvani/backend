import nodemailer from 'nodemailer';

const SMTP_HOST = process.env.SMTP_HOST;
const SMTP_PORT = process.env.SMTP_PORT || 587;
const SMTP_USER = process.env.SMTP_USER;
const SMTP_PASS = process.env.SMTP_PASS;
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@workbridge.com';
const APP_URL = process.env.APP_URL || 'http://localhost:5173';

let transporter = null;

if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT),
    secure: parseInt(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

export async function sendVerificationEmail(email, fullName, token) {
  const verifyUrl = `${APP_URL}/#verify-email?token=${token}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Inter, sans-serif; background: #f8fafc; padding: 20px; }
    .container { max-width: 480px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; }
    .logo { font-size: 24px; font-weight: 700; color: #2563eb; margin-bottom: 24px; }
    h1 { font-size: 20px; color: #1e293b; margin-bottom: 12px; }
    p { color: #64748b; line-height: 1.6; margin-bottom: 20px; }
    .btn { display: inline-block; padding: 12px 24px; background: #2563eb; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; }
    .btn:hover { background: #1d4ed8; }
    .footer { margin-top: 24px; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">WorkBridge</div>
    <h1>Verify your email</h1>
    <p>Hi ${fullName}, welcome to WorkBridge! Please click the button below to verify your email address and activate your account.</p>
    <a href="${verifyUrl}" class="btn">Verify Email</a>
    <p style="margin-top: 20px; font-size: 13px;">Or copy this link: <br><code>${verifyUrl}</code></p>
    <div class="footer">If you didn't create this account, please ignore this email.</div>
  </div>
</body>
</html>`;

  const text = `Hi ${fullName}, welcome to WorkBridge! Please verify your email: ${verifyUrl}`;

  if (transporter) {
    await transporter.sendMail({
      from: `WorkBridge <${FROM_EMAIL}>`,
      to: email,
      subject: 'Verify your WorkBridge email',
      text,
      html
    });
  }

  // Always return success so the flow works
  return { verifyUrl };
}

export async function sendPasswordResetEmail(email, fullName, token) {
  const resetUrl = `${APP_URL}/#reset-password?token=${token}`;

  const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Inter, sans-serif; background: #f8fafc; padding: 20px; }
    .container { max-width: 480px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 32px; }
    .logo { font-size: 24px; font-weight: 700; color: #2563eb; margin-bottom: 24px; }
    h1 { font-size: 20px; color: #1e293b; margin-bottom: 12px; }
    p { color: #64748b; line-height: 1.6; margin-bottom: 20px; }
    .btn { display: inline-block; padding: 12px 24px; background: #2563eb; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; }
    .footer { margin-top: 24px; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">WorkBridge</div>
    <h1>Reset your password</h1>
    <p>Hi ${fullName}, we received a request to reset your password. Click the button below to set a new password.</p>
    <a href="${resetUrl}" class="btn">Reset Password</a>
    <p style="margin-top: 20px; font-size: 13px;">Or copy this link: <br><code>${resetUrl}</code></p>
    <div class="footer">If you didn't request this, please ignore this email.</div>
  </div>
</body>
</html>`;

  const text = `Hi ${fullName}, reset your password here: ${resetUrl}`;

  if (transporter) {
    await transporter.sendMail({
      from: `WorkBridge <${FROM_EMAIL}>`,
      to: email,
      subject: 'Reset your WorkBridge password',
      text,
      html
    });
  }

  return { resetUrl };
}
