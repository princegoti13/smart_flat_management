import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { emitToRoom } from '../sockets/socketServer.js';
import { logger } from '../config/logger.js';

function getMailTransporter() {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

export async function sendEmail(to: string, subject: string, html: string): Promise<'SENT' | 'SKIPPED_NOT_CONFIGURED' | 'FAILED'> {
  const transporter = getMailTransporter();
  if (!transporter) {
    return 'SKIPPED_NOT_CONFIGURED';
  }
  try {
    await transporter.sendMail({
      from: env.SMTP_USER,
      to,
      subject,
      html,
    });
    return 'SENT';
  } catch (err) {
    logger.warn(`Email delivery failed to ${to}`, err);
    return 'FAILED';
  }
}

export async function sendWhatsAppMessage(phone: string, text: string): Promise<'SENT' | 'SKIPPED_NOT_CONFIGURED' | 'FAILED'> {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return 'SKIPPED_NOT_CONFIGURED';
  }
  try {
    const cleanPhone = phone.replace(/[^\d]/g, '');
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: cleanPhone,
          type: 'text',
          text: { body: text },
        }),
      }
    );
    return res.ok ? 'SENT' : 'FAILED';
  } catch {
    return 'FAILED';
  }
}

export async function notifyUsers(params: {
  societyId: string;
  wingId?: string;
  recipientUserIds: string[];
  title: string;
  message: string;
  type: 'MAINTENANCE' | 'PAYMENT' | 'COMPLAINT' | 'EXPENSE' | 'EVENT' | 'MEETING' | 'ANNOUNCEMENT' | 'EMERGENCY' | 'SYSTEM';
  linkUrl?: string;
  sendEmailFlag?: boolean;
  sendWhatsAppFlag?: boolean;
}) {
  const uniqueIds = [...new Set(params.recipientUserIds)];
  if (!uniqueIds.length) return [];

  const users = await User.find({ _id: { $in: uniqueIds }, isActive: true }).select('email phone').lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u]));

  const created = [];
  for (const uid of uniqueIds) {
    const u = userMap.get(uid);
    const emailStatus = params.sendEmailFlag && u?.email
      ? await sendEmail(u.email, params.title, `<p>${params.message}</p>`)
      : 'SKIPPED_NOT_CONFIGURED';
    const waStatus = params.sendWhatsAppFlag && u?.phone
      ? await sendWhatsAppMessage(u.phone, `${params.title}: ${params.message}`)
      : 'SKIPPED_NOT_CONFIGURED';

    const doc = await Notification.create({
      societyId: params.societyId,
      wingId: params.wingId,
      recipientUserId: uid,
      title: params.title,
      message: params.message,
      type: params.type,
      linkUrl: params.linkUrl,
      channels: {
        inApp: 'SENT',
        email: emailStatus,
        whatsapp: waStatus,
      },
    });
    created.push(doc);
    emitToRoom(`user:${uid}`, 'notification:new', doc);
  }
  return created;
}
