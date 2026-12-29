import nodemailer from "nodemailer";

export async function sendOtpEmail({ toEmail, otp }) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  const hasSmtp = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

  if (!hasSmtp) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP credentials are missing in production.");
    }
    console.log(`\n[DEV OTP] Verification code: ${otp} (expires in 10 min)\n`);
    return;
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to: toEmail,
    subject: "Your Peer Support verification code",
    text: `Your 6-digit verification code is ${otp}. It expires in 10 minutes. We never store your email address.`,
  });
}