import nodemailer from "nodemailer";

function parseSender(rawFrom, fallbackEmail) {
  const value = String(rawFrom || "").trim();
  const match = value.match(/^(?:"?([^"<]+?)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || "Sahaj").trim(),
      email: match[2].trim(),
    };
  }
  if (value.includes("@")) {
    return { name: "Sahaj", email: value };
  }
  return { name: "Sahaj", email: String(fallbackEmail || "").trim() };
}

function buildOtpHtml(code) {
  return `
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
  `;
}

export async function sendOtpEmail({ toEmail, otp }) {
  const {
    BREVO_API_KEY,
    BREVO_SENDER_EMAIL,
    BREVO_SENDER_NAME,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM,
  } = process.env;

  const code = String(otp || "");
  const subject = `${code} is your Sahaj verification code`;
  const text = `Your Sahaj 6-digit verification code is ${code}. It expires in 10 minutes. We never store your email address in plain text.`;
  const html = buildOtpHtml(code);

  // Render free tier par port 443 (HTTPS) block nahi hota
  if (BREVO_API_KEY) {
    const fallbackSender = parseSender(SMTP_FROM, SMTP_USER);
    const senderEmail = (BREVO_SENDER_EMAIL || fallbackSender.email || "").trim();
    const senderName = (BREVO_SENDER_NAME || fallbackSender.name || "Sahaj").trim();

    if (!senderEmail) {
      throw new Error("BREVO_SENDER_EMAIL (or SMTP_FROM/SMTP_USER) is missing.");
    }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": BREVO_API_KEY.trim(),
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: toEmail }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Brevo API error (${res.status}): ${errText || "Failed to send OTP email"}`);
    }
    return;
  }

  // Local development ke liye SMTP fallback
  const cleanPass = String(SMTP_PASS || "").replace(/\s+/g, "");
  const hasSmtp = Boolean(SMTP_HOST && SMTP_USER && cleanPass);

  if (!hasSmtp) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email credentials are missing in production (set BREVO_API_KEY).");
    }
    console.log(`\n[DEV OTP] Verification code: ${code} (expires in 10 min)\n`);
    return;
  }

  const port = Number(SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
    auth: { user: SMTP_USER, pass: cleanPass },
  });

  await transporter.sendMail({
    from: SMTP_FROM || `Sahaj <${SMTP_USER}>`,
    to: toEmail,
    subject,
    text,
    html,
  });
}
