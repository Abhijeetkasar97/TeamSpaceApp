import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let transporter = null;

const isSmtpConfigured = Boolean(
  env.smtp.host &&
    env.smtp.user &&
    env.smtp.pass &&
    !env.smtp.user.startsWith('your_')
);

const getTransporter = () => {
  if (transporter) return transporter;
  if (!isSmtpConfigured) return null;

  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
  return transporter;
};

export const sendEmail = async ({ to, subject, html, text }) => {
  const client = getTransporter();
  if (!client) {
    if (env.nodeEnv !== 'test') {
      console.log(`[Email Mock] To: ${to} | Subject: ${subject}`);
    }
    return { mocked: true, accepted: [to] };
  }

  return client.sendMail({
    from: env.smtp.from,
    to,
    subject,
    html,
    text,
  });
};

export const sendPasswordResetEmail = async ({ to, name, resetUrl }) =>
  sendEmail({
    to,
    subject: 'Reset your TeamSpace password',
    text: `Hi ${name},\n\nReset your TeamSpace password using this link: ${resetUrl}\n\nThis link expires in 30 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; padding: 24px;">
        <h2>Reset your TeamSpace password</h2>
        <p>Hi ${name},</p>
        <p>We received a request to reset your password. Click below to set a new password:</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">Reset Password</a></p>
        <p style="color:#666;font-size:13px;">This link expires in 30 minutes. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });

export const sendTeamInvitationEmail = async ({ to, teamName, inviterName, role, inviteUrl }) =>
  sendEmail({
    to,
    subject: `You're invited to join ${teamName} on TeamSpace`,
    text: `Hi,\n\n${inviterName} invited you to join "${teamName}" as ${role} on TeamSpace.\nAccept here: ${inviteUrl}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: auto; padding: 24px;">
        <h2>TeamSpace Invitation</h2>
        <p><strong>${inviterName}</strong> has invited you to join the team <strong>${teamName}</strong> as <strong>${role}</strong>.</p>
        <p><a href="${inviteUrl}" style="display:inline-block;padding:12px 20px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">View Invitation</a></p>
      </div>
    `,
  });
