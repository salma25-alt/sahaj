import nodemailer from "nodemailer";

export async function sendOtpEmail({ toEmail, otp }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const cleanPass = String(SMTP_PASS || "").replace(/\s+/g, "");
  const hasSmtp = Boolean(SMTP_HOST && SMTP_USER && cleanPass);

  if (!hasSmtp) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP credentials are missing in production.");
    }
    console.log(`\n[DEV OTP] Verification code: ${otp} (expires in 10 min)\n`);
    return;
  }

  const port = Number(SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: cleanPass },
  });

  const code = String(otp || "");
  await transporter.sendMail({
    from: SMTP_FROM || `Sahaj <${SMTP_USER}>`,
    to: toEmail,
    subject: `${code} is your Sahaj verification code`,
    text: `Your Sahaj 6-digit verification code is ${code}. It expires in 10 minutes. We never store your email address in plain text.`,
    html: `
      <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:460px;margin:0 auto;padding:24px 18px;background:#f4f7fb;border-radius:16px;">
        <div style="background:#ffffff;border:1px solid #dce6ec;border-radius:14px;padding:24px;">
          <div style="font-size:19px;font-weight:800;color:#1e333c;letter-spacing:-0.02em;margin-bottom:8px;">
            Sa<span style="color:#2563a6;">haj</span>
          </div>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#536b7f;">
            Use this 6-digit code to verify your anonymous account. It expires in <strong>10 minutes</strong>.
          </p>
          <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#183247;background:#f1f6fa;border:1px solid #d2e1ed;border-radius:12px;padding:14px 16px;text-align:center;">
            ${code}
          </div>
          <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#6c7f8c;">
            If you didn&rsquo;t request this code, you can safely ignore this email.
          </p>
        </div>
      </div>
    `,
  });
}
