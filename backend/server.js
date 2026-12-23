require('dotenv').config();
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const nodemailer = require('nodemailer');
const db = require('./database');
const { GoogleGenAI } = require('@google/genai');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const compression = require('compression');
const NodeCache = require('node-cache');
const Jimp = require('jimp');
const { AP_DISTRICTS, detectDistrict } = require('./apDistricts');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const app = express();
app.use(compression()); // Compress all responses
app.use(cors());
app.use(express.json());

// Initialize cache with 5 minutes TTL
const cache = new NodeCache({ stdTTL: 300 });

// Clear cache helper
// clearCache: to handle client requests for clearCache and it processes the request to interact with database/AI and returns a response
const clearCache = () => {
  cache.flushAll();
};

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'civic_reports',
    allowed_formats: ['jpg', 'png', 'jpeg'],
  },
});
const upload = multer({ storage: storage });
const memoryUpload = multer({ storage: multer.memoryStorage() });

const SECRET_KEY = 'super_secret_key_for_this_app_only'; // In production, use env variable

// Generate a random 6-digit OTP
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

// Validate email format
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());

// Send Email OTP via Gmail SMTP (EMAIL_USER / EMAIL_PASS) with HTTPS Email Relay fallback (Apps Script / Brevo / Resend)
async function sendOTPEmail(toEmail, otp) {
  const emailUser = (process.env.EMAIL_USER || 'citizenproblemreporter23@gmail.com').trim();
  const emailPass = (process.env.EMAIL_PASS || '').trim();
  const emailWebhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
  const brevoApiKey = (process.env.BREVO_API_KEY || '').trim();
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const subject = `${otp} is your AP Civic Reporter verification code`;

  const htmlContent = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;">
      <div style="background: #064E3B; padding: 24px 28px; text-align: center;">
        <h2 style="color: #ffffff; margin: 0; font-size: 20px;">AP Civic Problem Reporter</h2>
        <p style="color: #A7F3D0; margin: 6px 0 0 0; font-size: 13px;">Mandatory Citizen Email Verification</p>
      </div>
      <div style="padding: 28px;">
        <p style="color: #1e293b; font-size: 15px; margin-top: 0;">Hello Citizen,</p>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          Use the One-Time Password (OTP) below to verify your email address and complete your registration:
        </p>
        <div style="background: #F0FDF4; border: 2px dashed #10B981; border-radius: 12px; padding: 18px; text-align: center; margin: 22px 0;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #064E3B;">${otp}</span>
        </div>
        <p style="color: #64748b; font-size: 12.5px; line-height: 1.5; margin-bottom: 0;">
          This code expires in <strong>10 minutes</strong>. Do not share this code with anyone.
        </p>
      </div>
    </div>
  `;

  let lastErr;

  // 1. Primary: Direct Nodemailer Gmail SMTP (EMAIL_USER / EMAIL_PASS)
  if (emailUser && emailPass) {
    const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
    const smtpAttempts = process.env.SMTP_PORT
      ? [{ port: parseInt(process.env.SMTP_PORT, 10), secure: process.env.SMTP_SECURE === 'true' }]
      : [
          { port: 465, secure: true },
          { port: 587, secure: false }
        ];

    for (const attempt of smtpAttempts) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: attempt.port,
          secure: attempt.secure,
          family: 4,
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
          auth: {
            user: emailUser,
            pass: emailPass
          }
        });

        await transporter.sendMail({
          from: `"AP Civic Reporter" <${emailUser}>`,
          to: toEmail,
          subject,
          text: `Your AP Civic Problem Reporter verification OTP is: ${otp}. It expires in 10 minutes.`,
          html: htmlContent
        });
        return;
      } catch (err) {
        lastErr = err;
        console.warn(`SMTP attempt on port ${attempt.port} failed:`, err.message);
        if (err.code === 'EAUTH') break;
      }
    }
  }

  // 2. Fallback: Google Apps Script Web App HTTPS Relay (port 443)
  if (emailWebhookUrl) {
    const resp = await fetch(emailWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: (process.env.EMAIL_WEBHOOK_SECRET || '').trim(),
        to: toEmail,
        subject,
        html: htmlContent,
        text: `Your AP Civic Problem Reporter verification OTP is: ${otp}. It expires in 10 minutes.`
      })
    });
    const bodyText = await resp.text();
    if (!resp.ok || bodyText.trim() !== 'OK') {
      throw new Error(`Email webhook error (${resp.status}): ${bodyText.slice(0, 150)}`);
    }
    return;
  }

  // 3. Fallback: Brevo HTTPS Transactional Email API (port 443)
  if (brevoApiKey) {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'AP Civic Reporter', email: emailUser },
        to: [{ email: toEmail }],
        subject,
        htmlContent
      })
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`Brevo API error: ${errBody}`);
    }
    return;
  }

  // 4. Fallback: Resend HTTPS API (port 443)
  if (resendApiKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'AP Civic Reporter <onboarding@resend.dev>',
        to: [toEmail],
        subject,
        html: htmlContent
      })
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      throw new Error(`Email provider error: ${errBody}`);
    }
    return;
  }

  throw lastErr || new Error('Email service credentials (EMAIL_USER / EMAIL_PASS) are not configured on the server.');
}

// Helper function to fetch URL to base64
async function urlToBase64(url) {
  const response = await fetch(url);
  const buffer = await response.arrayBuffer();
  return Buffer.from(buffer).toString('base64');
}

// Real-Time Server-Sent Events (SSE) client registries for Citizen & Agent apps
const citizenStreams = new Map(); // userId -> Set<res>
const agentStreams = new Map();   // staffId -> Set<res>

function addStreamClient(map, key, res) {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(res);
}

function removeStreamClient(map, key, res) {
  const set = map.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) map.delete(key);
}

function broadcastSSE(map, key, payload) {
  const set = map.get(key);
  if (!set || set.size === 0) return;
  const msg = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(msg);
    } catch (e) {
      set.delete(res);
    }
  }
}

// Helper function to send Expo Push Notification to a direct token
async function sendPushNotificationToToken(pushToken, title, body, data = {}) {
  try {
    if (pushToken && pushToken.startsWith('ExponentPushToken')) {
      const message = {
        to: pushToken,
        sound: 'default',
        priority: 'high',
        channelId: 'civic_alerts',
        title: title,
        body: body,
        data: { ...data, title, body },
      };

      const resp = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      });
      if (!resp.ok) {
        const text = await resp.text();
        console.warn('Expo Push API non-OK:', resp.status, text);
      } else {
        console.log(`Sent push notification to ${pushToken}`);
      }
    }
  } catch (err) {
    console.error('Error sending push notification:', err);
  }
}

// Helper function to send Real-Time Push Notification + SSE + DB persistence to Citizen (by User ID)
async function sendPushNotification(userId, title, body, meta = {}) {
  try {
    const reportId = meta.reportId || null;
    const type = meta.type || 'general';

    // 1. Save Notification to DB for persistent history & real-time delta sync
    const inserted = await db.query(
      'INSERT INTO notifications (user_id, report_id, type, title, message) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [userId, reportId, type, title, body]
    );
    const notifRow = inserted.rows[0];

    // 2. Broadcast immediately via SSE stream if Citizen app is connected
    broadcastSSE(citizenStreams, Number(userId), { event: 'notification', notification: notifRow });

    // 3. Send remote Expo Push Notification if token exists
    const result = await db.query('SELECT push_token FROM users WHERE id = $1', [userId]);
    if (result.rows.length > 0 && result.rows[0].push_token) {
      await sendPushNotificationToToken(result.rows[0].push_token, title, body, { reportId, type, notificationId: notifRow.id });
    }
  } catch (err) {
    console.error('Error in sendPushNotification:', err);
  }
}

// Helper function to send Real-Time Push Notification + SSE + DB persistence to Field Agent (by Staff ID)
async function sendAgentPushNotification(staffId, title, body, meta = {}) {
  try {
    const reportId = meta.reportId || null;
    const type = meta.type || 'task';

    // 1. Save Notification to DB for Agent inbox & real-time delta sync
    const inserted = await db.query(
      'INSERT INTO notifications (staff_id, report_id, type, title, message) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [staffId, reportId, type, title, body]
    );
    const notifRow = inserted.rows[0];

    // 2. Broadcast immediately via SSE stream if Agent app is connected
    broadcastSSE(agentStreams, Number(staffId), { event: 'notification', notification: notifRow });

    // 3. Send remote Expo Push Notification if token exists
    const staffRes = await db.query('SELECT push_token FROM staff WHERE id = $1', [staffId]);
    if (staffRes.rows.length > 0 && staffRes.rows[0].push_token) {
      await sendPushNotificationToToken(staffRes.rows[0].push_token, title, body, { reportId, type, notificationId: notifRow.id });
    }
  } catch (err) {
    console.error('Error in sendAgentPushNotification:', err);
  }
}

// Get User Notifications (supports ?afterId= for instant delta checks)
// /notifications: to handle client requests for /notifications and it processes the request to interact with database/AI and returns a response
app.get('/notifications', authenticateToken, async (req, res) => {
  try {
    const afterId = parseInt(req.query.afterId || '0', 10);
    const sql = afterId > 0
      ? 'SELECT * FROM notifications WHERE user_id = $1 AND id > $2 ORDER BY id ASC'
      : 'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50';
    const params = afterId > 0 ? [req.user.userId, afterId] : [req.user.userId];
    const result = await db.query(sql, params);
    res.json({ notifications: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Mark all Citizen notifications as read
app.put('/notifications/read', authenticateToken, async (req, res) => {
  try {
    await db.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.userId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications read' });
  }
});

// Real-Time SSE Stream for Citizen App
app.get('/notifications/stream', (req, res) => {
  const token = (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]) || req.query.token;
  if (!token) return res.sendStatus(401);

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err || !user.userId) return res.sendStatus(403);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const userId = Number(user.userId);
    addStreamClient(citizenStreams, userId, res);
    res.write(`data: ${JSON.stringify({ event: 'connected', userId })}\n\n`);

    const keepAlive = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (e) {}
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      removeStreamClient(citizenStreams, userId, res);
    });
  });
});

// Check Phone Number Uniqueness Route
app.post('/check-phone', async (req, res) => {
  const phone = (req.body.phone || req.body.identifier || '').trim();
  if (!phone || !/^\d{10}$/.test(phone)) {
    return res.status(400).json({ error: 'Valid 10-digit phone number is required.' });
  }
  try {
    const existing = await db.query(`SELECT id FROM users WHERE TRIM(identifier) = $1`, [phone]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ exists: true, error: 'Phone number already existed' });
    }
    res.json({ exists: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Send Email OTP Route (Mandatory Email Verification for Registration)
app.post('/send-email-otp', async (req, res) => {
  const cleanEmail = (req.body.email || req.body.identifier || '').trim().toLowerCase();
  const phone = (req.body.phone || '').trim();
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  try {
    // Reject immediately if the phone number already exists
    if (phone) {
      const existingPhone = await db.query(`SELECT id FROM users WHERE TRIM(identifier) = $1`, [phone]);
      if (existingPhone.rows.length > 0) {
        return res.status(409).json({ error: 'Phone number already existed' });
      }
    }

    // Reject if email is already registered to another user
    const existing = await db.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(identifier) = $1`,
      [cleanEmail]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'This email address is already registered. Please log in.' });
    }

    const otp = generateOTP();
    const otpHash = await bcrypt.hash(otp, 8);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await db.query(
      `INSERT INTO email_otps (email, otp_hash, expires_at, attempts, verified, created_at)
       VALUES ($1, $2, $3, 0, FALSE, CURRENT_TIMESTAMP)
       ON CONFLICT (email)
       DO UPDATE SET otp_hash = EXCLUDED.otp_hash, expires_at = EXCLUDED.expires_at, attempts = 0, verified = FALSE, created_at = CURRENT_TIMESTAMP`,
      [cleanEmail, otpHash, expiresAt]
    );

    await sendOTPEmail(cleanEmail, otp);
    res.json({ success: true, message: `6-digit verification OTP sent to ${cleanEmail}` });
  } catch (err) {
    console.error('Send Email OTP error:', err.message);
    res.status(500).json({
      error: err.message.includes('Invalid login') || err.message.includes('535')
        ? 'Server email SMTP credentials need to be updated (Gmail App Password rejected).'
        : `Failed to send verification email: ${err.message}`
    });
  }
});

// Verify Email OTP Route
app.post('/verify-email-otp', async (req, res) => {
  const cleanEmail = (req.body.email || req.body.identifier || '').trim().toLowerCase();
  const otp = (req.body.otp || '').toString().trim();

  if (!isValidEmail(cleanEmail) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ error: 'Valid email address and 6-digit OTP are required.' });
  }

  try {
    const result = await db.query(`SELECT * FROM email_otps WHERE email = $1`, [cleanEmail]);
    const record = result.rows[0];
    if (!record) {
      return res.status(400).json({ error: 'No OTP requested for this email. Please tap Send OTP first.' });
    }

    if (new Date() > new Date(record.expires_at)) {
      return res.status(400).json({ error: 'OTP has expired. Please request a new code.' });
    }

    if (record.attempts >= 5) {
      return res.status(429).json({ error: 'Too many invalid attempts. Please request a new OTP.' });
    }

    const isMatch = await bcrypt.compare(otp, record.otp_hash);
    if (!isMatch) {
      await db.query(`UPDATE email_otps SET attempts = attempts + 1 WHERE email = $1`, [cleanEmail]);
      return res.status(400).json({ error: 'Invalid OTP code. Please check your inbox and try again.' });
    }

    await db.query(`UPDATE email_otps SET verified = TRUE WHERE email = $1`, [cleanEmail]);

    const emailVerificationToken = jwt.sign(
      { email: cleanEmail, purpose: 'email_verification' },
      SECRET_KEY,
      { expiresIn: '30m' }
    );

    res.json({
      success: true,
      message: 'Email verified successfully!',
      emailVerificationToken
    });
  } catch (err) {
    console.error('Verify Email OTP error:', err.message);
    res.status(500).json({ error: 'Failed to verify OTP' });
  }
});

// Register Route (Mandatory Verified Email ID)
// /register: to handle client requests for /register and it processes the request to interact with database/AI and returns a response
app.post('/register', async (req, res) => {
  const identifier = (req.body.identifier || req.body.phone || '').trim();
  const cleanEmail = (req.body.email || '').trim().toLowerCase();
  const emailVerificationToken = req.body.emailVerificationToken;
  const password = req.body.password;
  const name = req.body.name;
  const securityQuestion = req.body.securityQuestion;
  const securityAnswer = req.body.securityAnswer;

  if (!identifier || !/^\d{10}$/.test(identifier)) {
    return res.status(400).json({ error: 'Valid 10-digit phone number is required.' });
  }
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Valid Email ID is mandatory.' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (!emailVerificationToken) {
    return res.status(403).json({ error: 'Email verification via OTP is mandatory before registration.' });
  }

  try {
    // 1. Verify signed emailVerificationToken matches the submitted email
    let decoded;
    try {
      decoded = jwt.verify(emailVerificationToken, SECRET_KEY);
    } catch (tokenErr) {
      return res.status(403).json({ error: 'Email verification expired or invalid. Please verify your email OTP again.' });
    }

    if (decoded.purpose !== 'email_verification' || decoded.email !== cleanEmail) {
      return res.status(403).json({ error: 'Email does not match verified OTP email.' });
    }

    // 2. Confirm OTP record is verified in DB
    const otpCheck = await db.query(`SELECT verified FROM email_otps WHERE email = $1`, [cleanEmail]);
    if (!otpCheck.rows[0] || !otpCheck.rows[0].verified) {
      return res.status(403).json({ error: 'Please complete OTP verification for this email ID.' });
    }

    // 3. Check duplicate phone or email
    const dupCheck = await db.query(
      `SELECT identifier, email FROM users WHERE TRIM(identifier) = $1 OR LOWER(email) = $2`,
      [identifier, cleanEmail]
    );
    if (dupCheck.rows.length > 0) {
      const existing = dupCheck.rows[0];
      if ((existing.identifier || '').trim() === identifier) {
        return res.status(409).json({ error: 'Phone number already existed' });
      }
      return res.status(409).json({ error: 'Email ID already existed' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(
      `INSERT INTO users (identifier, email, email_verified, password, name, security_question, security_answer) VALUES ($1, $2, TRUE, $3, $4, $5, $6) RETURNING id`,
      [identifier, cleanEmail, hashedPassword, name || '', securityQuestion || null, securityAnswer ? securityAnswer.toLowerCase().trim() : null]
    );

    // Clean up used OTP record
    await db.query(`DELETE FROM email_otps WHERE email = $1`, [cleanEmail]);

    res.status(201).json({ message: 'User created', userId: result.rows[0].id });
  } catch (error) {
    if (error.message.includes('unique constraint') || error.code === '23505') {
      if (error.constraint && error.constraint.includes('email')) {
        return res.status(409).json({ error: 'Email ID already existed' });
      }
      return res.status(409).json({ error: 'Phone number already existed' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Login Route (Supports Phone number or Verified Email ID)
// /login: to handle client requests for /login and it processes the request to interact with database/AI and returns a response
app.post('/login', async (req, res) => {
  const identifier = (req.body.identifier || req.body.phone || '').trim();
  const password = req.body.password;
  console.log(`[LOGIN ATTEMPT] identifier: "${identifier}"`);

  if (!identifier || !password) {
    return res.status(400).json({ error: 'Phone/Email and password required' });
  }

  try {
    const result = await db.query(
      `SELECT * FROM users WHERE identifier = $1 OR LOWER(email) = LOWER($1)`,
      [identifier]
    );
    const user = result.rows[0];
    if (!user) {
      return res.status(400).json({ error: 'user is not registered' });
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid email/phone or password' });
    }

    const token = jwt.sign({ userId: user.id }, SECRET_KEY, { expiresIn: '365d' });
    res.json({ token, userId: user.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Security Question Route
// /get-security-question: to handle client requests for /get-security-question and it processes the request to interact with database/AI and returns a response
app.post('/get-security-question', async (req, res) => {
  const identifier = (req.body.identifier || '').trim();
  if (!identifier) return res.status(400).json({ error: 'Phone number or Email required' });

  try {
    const result = await db.query(`SELECT security_question FROM users WHERE identifier = $1 OR LOWER(email) = LOWER($1)`, [identifier]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!user.security_question) return res.status(400).json({ error: 'No security question set for this account' });
    
    res.json({ question: user.security_question });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Verify Security Answer Route
// /verify-security-answer: to handle client requests for /verify-security-answer and it processes the request to interact with database/AI and returns a response
app.post('/verify-security-answer', async (req, res) => {
  const identifier = (req.body.identifier || '').trim();
  const { answer } = req.body;
  if (!identifier || !answer) return res.status(400).json({ error: 'Phone/Email and answer required' });

  try {
    const result = await db.query(`SELECT security_answer FROM users WHERE identifier = $1 OR LOWER(email) = LOWER($1)`, [identifier]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    if (!user.security_answer || user.security_answer !== answer.toLowerCase().trim()) {
      return res.status(400).json({ error: 'Incorrect security answer' });
    }

    res.json({ success: true, message: 'Answer verified' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reset Password Route (via Security Question)
// /reset-password: to handle client requests for /reset-password and it processes the request to interact with database/AI and returns a response
app.post('/reset-password', async (req, res) => {
  const identifier = (req.body.identifier || '').trim();
  const { newPassword } = req.body;
  if (!identifier || !newPassword) return res.status(400).json({ error: 'Phone/Email and new password required' });

  try {
    const hashedNew = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password = $1 WHERE identifier = $2 OR LOWER(email) = LOWER($2)', [hashedNew, identifier]);
    res.json({ message: 'Password reset successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Middleware to verify JWT
// authenticateToken: to handle client requests for authenticateToken and it processes the request to interact with database/AI and returns a response
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token == null) return res.sendStatus(401);

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

// --- AGENT ENDPOINTS ---

// Agent Login
// /agent-login: to handle client requests for /agent-login and it processes the request to interact with database/AI and returns a response
app.post('/agent-login', async (req, res) => {
  const phone = req.body.phone;
  if (!phone) return res.status(400).json({ error: 'Phone number required' });

  try {
    const result = await db.query(`SELECT * FROM staff WHERE phone = $1`, [phone]);
    const staff = result.rows[0];
    if (!staff) return res.status(400).json({ error: 'Agent not found' });

    const token = jwt.sign({ staffId: staff.id, department: staff.department }, SECRET_KEY, { expiresIn: '365d' });
    res.json({ token, staff });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Middleware for agent auth
// authenticateAgent: to handle client requests for authenticateAgent and it processes the request to interact with database/AI and returns a response
function authenticateAgent(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token == null) return res.sendStatus(401);

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err || !user.staffId) return res.sendStatus(403);
    req.agent = user;
    next();
  });
}

// Verify agent still exists in database and return current agent profile
app.get('/agent/me', authenticateAgent, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, phone, department, district FROM staff WHERE id = $1`,
      [req.agent.staffId]
    );
    const staff = result.rows[0];
    if (!staff) return res.status(404).json({ error: 'Agent not found' });
    res.json({ staff });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update agent push token
// /agent/push-token: to handle client requests for /agent/push-token and it processes the request to interact with database/AI and returns a response
app.put('/agent/push-token', authenticateAgent, async (req, res) => {
  const { pushToken } = req.body;
  try {
    await db.query(`UPDATE staff SET push_token = $1 WHERE id = $2`, [pushToken, req.agent.staffId]);
    res.json({ message: 'Push token updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Agent Notifications (supports ?afterId= for instant delta checks)
app.get('/agent/notifications', authenticateAgent, async (req, res) => {
  try {
    const afterId = parseInt(req.query.afterId || '0', 10);
    const sql = afterId > 0
      ? 'SELECT * FROM notifications WHERE staff_id = $1 AND id > $2 ORDER BY id ASC'
      : 'SELECT * FROM notifications WHERE staff_id = $1 ORDER BY created_at DESC LIMIT 50';
    const params = afterId > 0 ? [req.agent.staffId, afterId] : [req.agent.staffId];
    const result = await db.query(sql, params);
    res.json({ notifications: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch agent notifications' });
  }
});

// Mark all Agent notifications as read
app.put('/agent/notifications/read', authenticateAgent, async (req, res) => {
  try {
    await db.query('UPDATE notifications SET is_read = TRUE WHERE staff_id = $1', [req.agent.staffId]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notifications read' });
  }
});

// Real-Time SSE Stream for Field Agent App
app.get('/agent/notifications/stream', (req, res) => {
  const token = (req.headers['authorization'] && req.headers['authorization'].split(' ')[1]) || req.query.token;
  if (!token) return res.sendStatus(401);

  jwt.verify(token, SECRET_KEY, (err, agent) => {
    if (err || !agent.staffId) return res.sendStatus(403);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const staffId = Number(agent.staffId);
    addStreamClient(agentStreams, staffId, res);
    res.write(`data: ${JSON.stringify({ event: 'connected', staffId })}\n\n`);

    const keepAlive = setInterval(() => {
      try { res.write(': ping\n\n'); } catch (e) {}
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      removeStreamClient(agentStreams, staffId, res);
    });
  });
});

// Get assigned reports for agent
// /agent/reports: to handle client requests for /agent/reports and it processes the request to interact with database/AI and returns a response
app.get('/agent/reports', authenticateAgent, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT r.*, u.identifier as reporter_identifier, u.name as reporter_name
      FROM reports r 
      LEFT JOIN users u ON r.user_id = u.id 
      WHERE r.assigned_staff_id = $1
      ORDER BY r.created_at DESC
    `, [req.agent.staffId]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Shared high-resolution forensic check for screen / monitor / phone / TV / printed / watermarked photos
async function runScreenForensics(rawBuffer, geminiKey, accountId, apiToken) {
  let forensicBuffer = rawBuffer;
  try {
    const img = await Jimp.read(rawBuffer);
    if (img.bitmap.width > 1600 || img.bitmap.height > 1600) {
      img.scaleToFit(1600, 1600);
    }
    forensicBuffer = await img.quality(92).getBufferAsync(Jimp.MIME_JPEG);
  } catch (e) {
    // Keep original buffer if Jimp cannot re-encode
  }

  const base64 = forensicBuffer.toString('base64');
  const forensicPrompt = `You are a strict forensic photo authenticity detector.
Determine whether this photo was captured by pointing a camera at ANY digital screen/monitor/laptop/TV/phone/tablet display, OR printed paper, OR is a stock-photo/screenshot with UI overlays (NOT a genuine direct outdoor camera photo of the physical real world).

Inspect VERY carefully for ALL of these cues:
1. Faint vertical, horizontal, or diagonal RGB subpixel grids or moire wave/rainbow banding patterns — especially visible on smooth or bright areas (puddles, water reflections, sky, walls, asphalt).
2. Black or dark vertical/horizontal letterbox sidebars, monitor bezels, laptop frames, rounded screen corners, or another phone's border.
3. Flat backlit glow, screen glare/reflections, viewing-angle washout, or blue-white digital display color cast.
4. Browser/app UI bars, scrollbars, mouse cursors, keyboard/desk edges, icons, or viewer controls.
5. Printed paper edges, halftone dot patterns, paper curl, staples, or tabletop surface underneath a photo.
6. Stock-photo watermarks (e.g., dreamstime, shutterstock, getty, istock, alamy).

Be strict: if there is clear evidence of a screen/monitor/display, printed photo, or stock watermark, set "is_screen_or_printed": true.
Return ONLY valid JSON:
{
  "is_screen_or_printed": boolean,
  "confidence": number (0.0 to 1.0),
  "cues": ["specific observed visual cue", ...]
}`;

  const evaluateResult = (rawText) => {
    let parsed = null;
    if (typeof rawText === 'object' && rawText !== null) {
      parsed = rawText;
    } else {
      const cleaned = String(rawText || '').replace(/```json/gi, '').replace(/```/g, '').trim();
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('Screen forensics response was not valid JSON');
      parsed = JSON.parse(match[0]);
    }
    const rawConf = Number(parsed.confidence);
    const conf = Number.isFinite(rawConf) ? (rawConf > 1 ? rawConf / 100 : rawConf) : 0;
    const cues = Array.isArray(parsed.cues)
      ? parsed.cues.map((c) => String(c).trim()).filter(Boolean)
      : [];
    const flagged = parsed.is_screen_or_printed === true || conf >= 0.55;
    return { flagged, confidence: conf, cues };
  };

  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const resp = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: [
          { text: forensicPrompt },
          { inlineData: { mimeType: 'image/jpeg', data: base64 } },
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.0,
        },
      });
      return evaluateResult(resp.text);
    } catch (e) {
      console.warn('Gemini screen forensics failed, trying Cloudflare fallback:', e.message);
    }
  }

  if (accountId && apiToken) {
    const cfResp = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-4-scout-17b-16e-instruct`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: forensicPrompt },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
              ],
            },
          ],
          max_tokens: 300,
          temperature: 0.0,
        }),
      }
    );
    if (!cfResp.ok) throw new Error(`Cloudflare forensics error: ${await cfResp.text()}`);
    const json = await cfResp.json();
    const content = json.result?.choices?.[0]?.message?.content ?? json.result?.response;
    return evaluateResult(content);
  }

  throw new Error('No vision provider available for screen forensics.');
}

// Resolve a report with a photo
// /agent/resolve: verifies Before vs After images using Gemini 3.5 Flash (primary) and Cloudflare Llama 4 Scout (fallback)
app.post('/agent/resolve', authenticateAgent, memoryUpload.single('image'), async (req, res) => {
  const reportId = req.body.reportId;
  if (!req.file || !reportId) return res.status(400).json({ error: 'Image and reportId required' });

  try {
    const mimeType = req.file.mimetype || 'image/jpeg';
    const newBase64 = req.file.buffer.toString("base64");

    const result = await db.query(
      'SELECT category, description, image_url FROM reports WHERE id = $1 AND assigned_staff_id = $2',
      [reportId, req.agent.staffId]
    );
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'Report not found or not assigned to you' });

    const geminiKey = (process.env.GEMINI_AGENT_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const apiToken = (process.env.CLOUDFLARE_USER_API_TOKEN || '').trim();

    if (!geminiKey && !(accountId && apiToken)) {
      return res.status(503).json({ error: 'AI verification service is not configured on the server. Submission blocked.' });
    }

    // 0. Dedicated high-resolution screen / monitor / printed photo rejection check FIRST
    try {
      const screenCheck = await runScreenForensics(req.file.buffer, geminiKey, accountId, apiToken);
      if (screenCheck.flagged) {
        const cueText = screenCheck.cues.length > 0 ? ` (${screenCheck.cues.slice(0, 2).join('; ')})` : '';
        return res.status(400).json({
          error: `Verification Failed: Screen, monitor, TV, phone display, or printed photo detected${cueText}. Please capture a real photo directly at the physical site.`,
          verification: {
            valid: false,
            is_screen_or_monitor_photo: true,
            screen_confidence: screenCheck.confidence,
            cues: screenCheck.cues,
            reason: `Screen/monitor/printed photo detected${cueText}.`,
          },
        });
      }
    } catch (forensicErr) {
      console.warn('Agent screen forensics warning (continuing to dual audit):', forensicErr.message);
    }

    // Prepare clear, reasonably sized JPEG buffers (max 1400px wide, q90) so screen artifacts & repair details stay crisp
    const resizeForVision = async (buffer) => {
      try {
        const img = await Jimp.read(buffer);
        if (img.bitmap.width > 1400) {
          img.resize(1400, Jimp.AUTO);
        }
        return await img.quality(90).getBufferAsync(Jimp.MIME_JPEG);
      } catch (e) {
        return buffer;
      }
    };

    const afterBuffer = await resizeForVision(req.file.buffer);
    const afterBase64 = afterBuffer.toString('base64');

    let beforeBase64 = null;
    if (row.image_url) {
      try {
        let optimizedUrl = row.image_url;
        if (optimizedUrl.includes('/upload/')) {
          optimizedUrl = optimizedUrl.replace('/upload/', '/upload/c_limit,w_1024/');
        }
        const beforeResp = await fetch(optimizedUrl);
        if (beforeResp.ok) {
          const beforeRaw = Buffer.from(await beforeResp.arrayBuffer());
          const beforeResized = await resizeForVision(beforeRaw);
          beforeBase64 = beforeResized.toString('base64');
        }
      } catch (e) {
        console.warn('Could not load Before image for comparison:', e.message);
      }
    }

    const promptText = beforeBase64
      ? `You are a strict, accurate municipal repair auditor. You are given TWO separate images:
- IMAGE 1 (BEFORE): The citizen's originally reported problem.
- IMAGE 2 (AFTER): The field agent's proof of repair.

Reported Category: "${row.category || 'Civic Issue'}"
Reported Description: "${row.description || 'Not provided'}"

STRICT SCREEN / MONITOR / FAKE PHOTO REJECTION POLICY:
Inspect IMAGE 2 (AFTER) very carefully for ANY signs that it was photographed from a computer monitor, laptop screen, smartphone/tablet display, TV, digital kiosk, or printed photo (e.g., screen bezels/frames, pixel grids, LCD/LED moire lines, screen glare/reflections, browser/app UI chrome, mouse cursors, keyboard/desk edges, or phone borders holding another image). Even if a repaired scene appears inside a display, you MUST set is_screen_or_monitor_photo: true and valid: false!

Carefully observe BOTH images and perform this strict step-by-step audit:
1. is_screen_or_monitor_photo: Set TRUE if IMAGE 2 (AFTER) appears to be taken of ANY screen, monitor, laptop, phone/tablet display, TV, or printed photo. Otherwise FALSE.
2. before_observation: Briefly describe the exact damaged/civic subject visible in IMAGE 1 (BEFORE).
3. after_observation: Briefly describe the exact scene visible in IMAGE 2 (AFTER).
4. same_image_reuse: Set TRUE if IMAGE 2 appears to be the same photo, a crop/re-capture, or essentially unchanged view of the SAME unfixed problem from IMAGE 1.
5. same_location_or_subject: Set TRUE only if IMAGE 2 shows the same type of civic asset/site as IMAGE 1 (e.g. both show the road/pothole area, both show the same electric pole/wires, both show the same garbage dump site, etc.). Random unrelated objects, selfies, blank walls, or completely different issues MUST be FALSE.
6. issue_resolved: Set TRUE ONLY if the specific civic hazard from IMAGE 1 is PHYSICALLY REPAIRED, FIXED, CLEARED, OR CLEANED in IMAGE 2. If the damage, pothole, fallen pole, hanging wires, leak, or garbage is STILL present or only partially visible/obscured, you MUST set FALSE.
7. environment_match: Set TRUE only if the permanent surroundings (road edges, buildings, walls, poles, trees, terrain) reasonably match the same physical site.
8. valid: Set TRUE ONLY when is_screen_or_monitor_photo is FALSE AND same_image_reuse is FALSE AND same_location_or_subject is TRUE AND issue_resolved is TRUE AND environment_match is TRUE.

Return ONLY valid JSON with these exact keys:
{
  "is_screen_or_monitor_photo": boolean,
  "before_observation": "string",
  "after_observation": "string",
  "same_image_reuse": boolean,
  "same_location_or_subject": boolean,
  "issue_resolved": boolean,
  "environment_match": boolean,
  "valid": boolean,
  "reason": "Clear 1-2 sentence explanation referencing what you observed in Before vs After."
}`
      : `You are a strict, accurate municipal repair auditor analyzing a single AFTER photo claiming a civic issue is resolved.
Reported Category: "${row.category || 'Civic Issue'}"
Reported Description: "${row.description || 'Not provided'}"

STRICT SCREEN / MONITOR / FAKE PHOTO REJECTION POLICY:
If the photo appears to be taken of a computer monitor, laptop screen, smartphone/tablet display, TV, digital kiosk, or printed photo (screen bezels, pixel grids, moire lines, screen glare, UI chrome, mouse cursor, or desk/phone edges), you MUST set is_screen_or_monitor_photo: true and valid: false!

Strictly check:
1. Is this a genuine direct outdoor physical photo (NOT a screen/monitor/printed photo)?
2. Does the photo clearly show the relevant municipal infrastructure in a GENUINELY REPAIRED/CLEAN state?
3. If the photo shows an unresolved issue, a screen/monitor, a random/unrelated object, a blank/blurry image, or anything unclear, set valid: false.

Return ONLY valid JSON:
{
  "is_screen_or_monitor_photo": boolean,
  "before_observation": "No Before image available.",
  "after_observation": "Brief description of what is visible.",
  "same_image_reuse": false,
  "same_location_or_subject": boolean,
  "issue_resolved": boolean,
  "environment_match": boolean,
  "valid": boolean,
  "reason": "Clear 1-2 sentence explanation."
}`;

    // Strict fail-closed parser & evaluator
    const parseAndValidateVerification = (rawText) => {
      let parsed = null;
      if (typeof rawText === 'object' && rawText !== null) {
        parsed = rawText;
      } else {
        const cleaned = String(rawText || '').replace(/```json/gi, '').replace(/```/g, '').trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error('AI response was not valid JSON');
        }
        parsed = JSON.parse(jsonMatch[0]);
      }

      const isScreenPhoto = parsed.is_screen_or_monitor_photo === true;
      const sameImageReuse = parsed.same_image_reuse === true;
      const sameSubject = parsed.same_location_or_subject === true;
      const issueResolved = parsed.issue_resolved === true;
      const envMatch = parsed.environment_match === true;

      // Fail-closed: EVERY check must explicitly pass!
      const isValid =
        !isScreenPhoto &&
        parsed.valid === true &&
        !sameImageReuse &&
        sameSubject &&
        issueResolved &&
        envMatch;

      let reason = typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim()
        : '';

      if (isScreenPhoto) {
        reason = 'Verification Failed: Screen, monitor, TV, phone display, or printed photos are strictly rejected. Capture a real photo directly at the physical site.';
      } else if (!reason) {
        if (sameImageReuse) {
          reason = 'Verification Failed: The uploaded photo appears to be the same or unchanged unfixed problem.';
        } else if (!sameSubject) {
          reason = 'Verification Failed: The uploaded image does not match the reported civic issue subject.';
        } else if (!issueResolved) {
          reason = 'Verification Failed: The civic issue is still visible or not fully repaired in the uploaded photo.';
        } else if (!envMatch) {
          reason = 'Verification Failed: The surrounding location/environment does not match the reported site.';
        } else if (isValid) {
          reason = 'Verified successfully. The reported issue has been resolved at the matching site.';
        } else {
          reason = 'Verification Failed: Could not confirm that the issue is resolved.';
        }
      }

      return {
        valid: isValid,
        is_screen_or_monitor_photo: isScreenPhoto,
        same_image_reuse: sameImageReuse,
        same_location_or_subject: sameSubject,
        issue_resolved: issueResolved,
        environment_match: envMatch,
        before_observation: parsed.before_observation || '',
        after_observation: parsed.after_observation || '',
        reason,
      };
    };

    let verification = null;
    let lastErrorMsg = 'AI verification failed.';

    // 1. Primary: Gemini 3.5 Flash (two separate high-res images + strict JSON schema)
    if (geminiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const contents = [{ text: promptText }];
        if (beforeBase64) {
          contents.push({ text: 'IMAGE 1 (BEFORE — Original Reported Issue):' });
          contents.push({ inlineData: { mimeType: 'image/jpeg', data: beforeBase64 } });
          contents.push({ text: 'IMAGE 2 (AFTER — Agent Proof of Resolution):' });
        }
        contents.push({ inlineData: { mimeType: 'image/jpeg', data: afterBase64 } });

        const resp = await ai.models.generateContent({
          model: 'gemini-3.5-flash',
          contents,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        });

        verification = parseAndValidateVerification(resp.text);
      } catch (gemErr) {
        console.warn('Gemini agent verification failed, trying Cloudflare fallback:', gemErr.message);
        lastErrorMsg = gemErr.message || lastErrorMsg;
      }
    }

    // 2. Fallback: Cloudflare Llama 4 Scout 17B Vision (two separate image_url parts)
    if (!verification && accountId && apiToken) {
      for (let attempt = 1; attempt <= 2 && !verification; attempt++) {
        try {
          const contentParts = [{ type: 'text', text: promptText }];
          if (beforeBase64) {
            contentParts.push({ type: 'text', text: 'IMAGE 1 (BEFORE):' });
            contentParts.push({
              type: 'image_url',
              image_url: { url: `data:image/jpeg;base64,${beforeBase64}` },
            });
            contentParts.push({ type: 'text', text: 'IMAGE 2 (AFTER):' });
          }
          contentParts.push({
            type: 'image_url',
            image_url: { url: `data:image/jpeg;base64,${afterBase64}` },
          });

          const cfResp = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-4-scout-17b-16e-instruct`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messages: [{ role: 'user', content: contentParts }],
                max_tokens: 600,
                temperature: 0.1,
              }),
            }
          );

          if (!cfResp.ok) throw new Error(`Cloudflare API Error: ${await cfResp.text()}`);
          const dataResp = await cfResp.json();
          if (!dataResp.success) throw new Error(JSON.stringify(dataResp.errors));

          const modelContent =
            dataResp.result?.choices?.[0]?.message?.content ??
            dataResp.result?.response;
          verification = parseAndValidateVerification(modelContent);
        } catch (cfErr) {
          console.error(`Cloudflare Llama 4 Scout attempt ${attempt} failed:`, cfErr.message);
          lastErrorMsg = cfErr.message || lastErrorMsg;
          if (attempt < 2) await sleep(1500);
        }
      }
    }

    if (!verification) {
      return res.status(502).json({
        error: `AI verification could not complete (${lastErrorMsg}). Submission blocked — please try again.`,
      });
    }

    if (!verification.valid) {
      return res.status(400).json({
        error: verification.reason,
        verification,
      });
    }

    // Only upload to Cloudinary IF AI validation strictly passes!
    const uploadResponse = await cloudinary.uploader.upload(
      `data:${mimeType};base64,${newBase64}`,
      { folder: 'complaints' }
    );
    const imageUrl = uploadResponse.secure_url;

    await db.query(
      `UPDATE reports SET status = 'Pending Verification', resolution_image_url = $1, completed_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [imageUrl, reportId]
    );

    // Fetch user_id to send real-time notification
    const userRes = await db.query('SELECT user_id, category FROM reports WHERE id = $1', [reportId]);
    if (userRes.rows.length > 0) {
      await sendPushNotification(
        userRes.rows[0].user_id,
        'Issue Repaired! 🛠️',
        `Your #${reportId} (${userRes.rows[0].category || 'Civic'}) issue has been fixed by the agent. Tap to verify & claim +40 Civic Points!`,
        { reportId: Number(reportId), type: 'repaired' }
      );
    }

    clearCache(); // Invalidate cache on update
    res.json({
      message: 'Report resolved, pending user verification',
      imageUrl,
      verification,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process resolution' });
  }
});

// --- END AGENT ENDPOINTS ---

// Admin: Get all users in the system
// /admin/users: to handle client requests for /admin/users and it processes the request to interact with database/AI and returns a response
app.get('/admin/users', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT u.id, u.identifier, u.name, u.points, u.created_at, COUNT(r.id) as complaints_count 
      FROM users u 
      LEFT JOIN reports r ON u.id = r.user_id 
      GROUP BY u.id 
      ORDER BY u.created_at DESC
    `);
    res.json({ users: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin Login Route (Super Admin or 26 District Admins)
app.post('/admin/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const result = await db.query('SELECT * FROM district_admins WHERE LOWER(username) = LOWER($1)', [username.trim()]);
    const admin = result.rows[0];
    if (!admin) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    const token = jwt.sign(
      { adminId: admin.id, username: admin.username, role: admin.role, district: admin.district },
      SECRET_KEY,
      { expiresIn: '30d' }
    );

    res.json({
      token,
      admin: {
        id: admin.id,
        username: admin.username,
        role: admin.role,
        district: admin.district
      }
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Admin: Get all 26 AP Districts with active stats
app.get('/admin/districts', async (req, res) => {
  try {
    const statsQuery = await db.query(`
      SELECT 
        district, 
        COUNT(CASE WHEN status != 'Solved' THEN 1 END) as active_complaints,
        COUNT(CASE WHEN status = 'Solved' THEN 1 END) as resolved_complaints,
        COUNT(*) as total_complaints
      FROM reports 
      WHERE district IS NOT NULL 
      GROUP BY district
    `);

    const staffStats = await db.query(`
      SELECT district, COUNT(*) as agent_count 
      FROM staff 
      WHERE district IS NOT NULL 
      GROUP BY district
    `);

    const statsMap = new Map();
    statsQuery.rows.forEach(r => statsMap.set(r.district, r));
    
    const staffMap = new Map();
    staffStats.rows.forEach(r => staffMap.set(r.district, parseInt(r.agent_count) || 0));

    const enrichedDistricts = AP_DISTRICTS.map(d => {
      const s = statsMap.get(d.name) || {};
      return {
        ...d,
        active_complaints: parseInt(s.active_complaints) || 0,
        resolved_complaints: parseInt(s.resolved_complaints) || 0,
        total_complaints: parseInt(s.total_complaints) || 0,
        agent_count: staffMap.get(d.name) || 0
      };
    });

    res.json({ districts: enrichedDistricts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Get staff members (optionally filtered by district)
app.get('/admin/staff', async (req, res) => {
  const { district } = req.query;
  try {
    let query = `SELECT * FROM staff`;
    const params = [];
    if (district && district !== 'all' && district !== 'All Districts') {
      query += ` WHERE (LOWER(TRIM(district)) = LOWER(TRIM($1)) OR LOWER(district) LIKE LOWER($2))`;
      params.push(district.trim());
      params.push(`%${district.trim()}%`);
    }
    query += ` ORDER BY name ASC`;
    const result = await db.query(query, params);
    res.json({ staff: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Create a new agent in a department and district
app.post('/admin/staff', async (req, res) => {
  const { name, phone, department, district } = req.body;
  const cleanedPhone = (phone || '').toString().replace(/\D/g, '');
  if (!name || !cleanedPhone || !department) {
    return res.status(400).json({ error: 'Name, phone, and department are required' });
  }

  if (cleanedPhone.length !== 10) {
    return res.status(400).json({ error: 'Phone number must be exactly 10 digits' });
  }

  const assignedDistrict = (district || 'Visakhapatnam').trim();

  try {
    // Check if agent phone already exists
    const existing = await db.query(`SELECT id FROM staff WHERE phone = $1`, [cleanedPhone]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'An agent with this phone number already exists' });
    }

    const result = await db.query(
      `INSERT INTO staff (name, phone, department, district) VALUES ($1, $2, $3, $4) RETURNING *`,
      [name.trim(), cleanedPhone, department.trim(), assignedDistrict]
    );
    res.status(201).json({ message: 'Agent created successfully', staff: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Assign staff to a report
app.post('/admin/reports/:id/assign', async (req, res) => {
  const { id } = req.params;
  const { staff_id } = req.body;
  if (!staff_id) return res.status(400).json({ error: 'staff_id required' });

  try {
    const result = await db.query(
      `UPDATE reports SET assigned_staff_id = $1, status = 'In Progress', progress_at = CURRENT_TIMESTAMP, reviewed_at = COALESCE(reviewed_at, CURRENT_TIMESTAMP) WHERE id = $2 RETURNING id, user_id, category, address, district`,
      [staff_id, id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Report not found' });

    const rep = result.rows[0];
    const staffInfo = await db.query(`SELECT name FROM staff WHERE id = $1`, [staff_id]);
    const staffName = staffInfo.rows[0]?.name || 'Municipal Staff';

    // 1. Notify the assigned Field Agent
    await sendAgentPushNotification(
      staff_id,
      'New Assignment 📋',
      `Task #${rep.id}: ${rep.category} issue at ${rep.address || 'assigned location'}`,
      { reportId: rep.id, type: 'assigned' }
    );

    // 2. Notify the Citizen in real time that an officer has been dispatched
    if (rep.user_id) {
      await sendPushNotification(
        rep.user_id,
        'Officer Dispatched! 👷',
        `Agent ${staffName} has been assigned to your #${rep.id} ${rep.category} complaint.`,
        { reportId: rep.id, type: 'assigned' }
      );
    }

    clearCache(); // Invalidate cache on update
    res.json({ message: 'Staff assigned successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Get reports (optionally filtered by district)
app.get('/admin/reports', async (req, res) => {
  const { district } = req.query;
  const cacheKey = district && district !== 'all' && district !== 'All Districts' 
    ? `admin_reports_${district.toLowerCase()}` 
    : 'admin_reports_all';

  try {
    res.set('Cache-Control', 'no-store');
    if (!process.env.VERCEL) {
      const cachedData = cache.get(cacheKey);
      if (cachedData) return res.json({ reports: cachedData });
    }

    let sql = `
      SELECT r.*, u.name as user_name, u.identifier as user_identifier, s.name as staff_name, s.district as staff_district
      FROM reports r 
      LEFT JOIN users u ON r.user_id = u.id 
      LEFT JOIN staff s ON r.assigned_staff_id = s.id
    `;
    const params = [];
    if (district && district !== 'all' && district !== 'All Districts') {
      sql += ` WHERE (LOWER(TRIM(r.district)) = LOWER(TRIM($1)) OR LOWER(r.district) LIKE LOWER($2))`;
      params.push(district.trim());
      params.push(`%${district.trim()}%`);
    }
    sql += ` ORDER BY r.created_at DESC`;

    const result = await db.query(sql, params);
    if (!process.env.VERCEL) {
      cache.set(cacheKey, result.rows);
    }
    res.json({ reports: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all reports (filtered by user) - includes assigned officer details (without contact numbers)
// /reports: to handle client requests for /reports and it processes the request to interact with database/AI and returns a response
app.get('/reports', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        r.id, r.user_id, r.category, r.description, r.department, r.lat, r.lng, 
        r.address, r.status, r.image_url, r.resolution_image_url, r.assigned_staff_id, 
        r.district, r.created_at, r.reviewed_at, r.progress_at, r.completed_at, r.solved_at,
        s.name as staff_name, s.department as staff_department, s.district as staff_district
      FROM reports r
      LEFT JOIN staff s ON r.assigned_staff_id = s.id
      WHERE r.user_id = $1 
      ORDER BY r.created_at DESC
    `, [req.user.userId]);
    res.json({ reports: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single report live details for real-time Amazon-style tracking (NO contact numbers)
app.get('/reports/:id', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(`
      SELECT 
        r.id, r.user_id, r.category, r.description, r.department, r.lat, r.lng, 
        r.address, r.status, r.image_url, r.resolution_image_url, r.assigned_staff_id, 
        r.district, r.created_at, r.reviewed_at, r.progress_at, r.completed_at, r.solved_at,
        s.name as staff_name, s.department as staff_department, s.district as staff_district
      FROM reports r
      LEFT JOIN staff s ON r.assigned_staff_id = s.id
      WHERE r.id = $1
    `, [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Report not found' });
    res.json({ report: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user profile
// /user: to handle client requests for /user and it processes the request to interact with database/AI and returns a response
app.get('/user', authenticateToken, async (req, res) => {
  try {
    const result = await db.query(`SELECT id, identifier, email, email_verified, name, points FROM users WHERE id = $1`, [req.user.userId]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Claim a reward (deduct points)
// /user/claim-reward: to handle client requests for /user/claim-reward and it processes the request to interact with database/AI and returns a response
app.post('/user/claim-reward', authenticateToken, async (req, res) => {
  const { cost, rewardName } = req.body;
  try {
    // Start transaction
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query('SELECT points FROM users WHERE id = $1 FOR UPDATE', [req.user.userId]);
      const currentPoints = result.rows[0].points;
      
      if (currentPoints < cost) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Not enough points to claim this reward.' });
      }
      
      await client.query('UPDATE users SET points = points - $1 WHERE id = $2', [cost, req.user.userId]);
      await client.query('COMMIT');
      res.json({ message: `Successfully claimed ${rewardName}!` });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update user profile
// /user: to handle client requests for /user and it processes the request to interact with database/AI and returns a response
app.put('/user', authenticateToken, async (req, res) => {
  const { name } = req.body;
  try {
    await db.query(`UPDATE users SET name = $1 WHERE id = $2`, [name, req.user.userId]);
    res.json({ message: 'Profile updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update push token
// /user/push-token: to handle client requests for /user/push-token and it processes the request to interact with database/AI and returns a response
app.put('/user/push-token', authenticateToken, async (req, res) => {
  const { pushToken } = req.body;
  try {
    await db.query(`UPDATE users SET push_token = $1 WHERE id = $2`, [pushToken, req.user.userId]);
    res.json({ message: 'Push token registered' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get public reports for map
// /reports/public: to handle client requests for /reports/public and it processes the request to interact with database/AI and returns a response
app.get('/reports/public', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    if (!process.env.VERCEL) {
      const cachedData = cache.get('public_reports');
      if (cachedData) return res.json(cachedData);
    }

    const result = await db.query(`
      SELECT id, category, department, lat, lng, status, created_at
      FROM reports
      WHERE status != 'Solved' AND lat IS NOT NULL AND lng IS NOT NULL
    `);
    
    if (!process.env.VERCEL) {
      cache.set('public_reports', result.rows);
    }
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const CATEGORY_TO_DEPARTMENT = {
  Road: 'Municipal Corporation (Road Maintenance)',
  Garbage: 'Municipal Corporation (Solid Waste Management)',
  Water: 'Municipal Corporation (Water Supply Department)',
  Sanitary: 'Municipal Corporation (Sanitation Department)',
  'Street Light': 'Electricity Board / Power Distribution Department',
  Electricity: 'Electricity Board / Power Distribution Department'
};

function normalizeCivicClassification(data) {
  if (!data || data.category === 'Invalid') return data;

  const validCategories = Object.keys(CATEGORY_TO_DEPARTMENT);
  const evidence = [
    data.visible_objects,
    data.primary_hazard,
    data.detected_object,
    data.title,
    data.description
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Prioritize dominant physical hazards (a downed electric pole across a road is Electricity, not Road)
  if (
    /(transformer|power\s*pole|utility\s*pole|electric(?:al)?\s*pole|electric(?:al)?\s*wire|power\s*line|live\s*wire|overhead\s*wire|overhead\s*cable|downed\s*wire|high\s*voltage|power\s*outage|electric(?:al)?\s*hazard|snapped\s*pole|fallen\s*pole)/.test(
      evidence
    )
  ) {
    data.category = 'Electricity';
  } else if (
    /(street\s*light|streetlight|lamp\s*post|lamppost|street\s*lamp)/.test(evidence) &&
    data.category !== 'Electricity'
  ) {
    data.category = 'Street Light';
  } else if (/(water\s*leak|water\s*pipe|burst\s*pipe|water\s*main|drinking\s*water|leaking\s*pipe|broken\s*pipe)/.test(evidence)) {
    data.category = 'Water';
  } else if (/(sewage|sewer|drainage|open\s*drain|clogged\s*drain|manhole|gutter|sanitary|wastewater)/.test(evidence)) {
    data.category = 'Sanitary';
  } else if (/(garbage|trash|litter|waste\s*dump|rubbish|dumpster|solid\s*waste|plastic\s*waste)/.test(evidence)) {
    data.category = 'Garbage';
  }

  if (validCategories.includes(data.category)) {
    data.department = CATEGORY_TO_DEPARTMENT[data.category];
  }
  return data;
}

// Analyze image using Gemini 3.5 Flash (primary) with Cloudflare Llama 4 Scout fallback + dedicated screen forensics
app.post('/analyze-image', authenticateToken, memoryUpload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Image is required' });

    const geminiKey = (process.env.GEMINI_API_KEY || process.env.GEMINI_AGENT_API_KEY || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    const apiToken = (process.env.CLOUDFLARE_USER_API_TOKEN || '').trim();

    if (!geminiKey && !(accountId && apiToken)) {
      return res.json({
        category: 'Invalid',
        rejection_reason: 'SERVER_ERROR',
        title: 'Analysis Unavailable',
        description: 'AI verification service is not configured on the server.',
        department: 'None',
      });
    }

    // 0. Dedicated high-resolution screen / monitor / printed / watermarked photo rejection check FIRST
    try {
      const screenCheck = await runScreenForensics(req.file.buffer, geminiKey, accountId, apiToken);
      if (screenCheck.flagged) {
        const cueSummary = screenCheck.cues.length > 0 ? ` Detected: ${screenCheck.cues.slice(0, 2).join('; ')}.` : '';
        return res.json({
          visible_objects: screenCheck.cues.join(', ') || 'screen/monitor display',
          is_screen_or_monitor_photo: true,
          screen_confidence: screenCheck.confidence,
          primary_hazard: 'screen photo',
          category: 'Invalid',
          rejection_reason: 'SCREEN_OR_BLURRY',
          detected_object: 'Screen or Monitor Photo',
          title: 'Screen / Monitor Photo Rejected',
          description: `This photo appears to be taken from a screen, monitor, printed photo, or watermarked source.${cueSummary} Please capture a real, direct photo outdoors at the physical site.`,
          department: 'None',
        });
      }
    } catch (forensicErr) {
      console.warn('Citizen screen forensics warning (continuing to main classifier):', forensicErr.message);
    }

    // Normalize size & format via Jimp (keep up to 1400px, q90 for crisp visual detail)
    let jpegBuffer = req.file.buffer;
    try {
      const img = await Jimp.read(req.file.buffer);
      img.scaleToFit(1400, 1400);
      jpegBuffer = await img.quality(90).getBufferAsync(Jimp.MIME_JPEG);
    } catch (imgErr) {
      console.warn('Jimp pre-resize skipped, using original buffer:', imgErr?.message);
    }
    const base64Image = jpegBuffer.toString('base64');

    const promptText = `You are an AI civic grievance inspector. Inspect this image carefully and identify ALL physical objects before classifying.

STRICT SCREEN / MONITOR / FAKE PHOTO POLICY:
You MUST strictly REJECT any photo taken of a computer monitor, laptop screen, TV screen, phone/tablet display, digital kiosk, printed photo, or watermarked stock image — EVEN IF the image inside that screen clearly shows a civic issue like a pothole, garbage, or broken pole! Look carefully for monitor frames/bezels, pixel grids, LCD/LED moire lines, black letterbox borders, screen glare/reflections, UI/browser bars, cursors, keyboard/desk edges, or stock watermarks. If ANY screen/display or photo-of-a-photo cue is present, reject IMMEDIATELY in Step 1.

Follow these inspection steps:

STEP 1: IS THIS A SCREEN/MONITOR PHOTO, PRINTED PHOTO, STOCK IMAGE, OR UNREADABLE/DARK IMAGE?
Return JSON:
{
  "visible_objects": "screen/monitor/display or blurry scene",
  "is_screen_or_monitor_photo": true,
  "primary_hazard": "screen photo",
  "category": "Invalid",
  "rejection_reason": "SCREEN_OR_BLURRY",
  "detected_object": "Screen or Blurry Image",
  "title": "Unclear or Screen Photo",
  "description": "This photo appears to be taken from a screen, monitor, or is too blurry. Please capture a real, direct photo at the physical outdoor site.",
  "department": "None"
}

STEP 2: IS THE IMAGE A PERSONAL, INDOOR, OR NON-CIVIC OBJECT?
Public civic infrastructure is ONLY genuine outdoor municipal assets photographed directly in the real world: utility/electric poles, power lines, transformers, street lights, water mains/pipes, sewage drains, garbage dumps, or damaged road pavement.
If this is a personal, indoor, or non-civic item (e.g. laptop, mobile phone, coffee mug, bottle, food, animal, person, selfie, indoor room, desk, furniture, shoes, clothing):
Return JSON:
{
  "visible_objects": "list what is visible",
  "is_screen_or_monitor_photo": false,
  "primary_hazard": "non-civic item",
  "category": "Invalid",
  "rejection_reason": "NON_CIVIC_OBJECT",
  "detected_object": "NAME_OF_OBJECT",
  "title": "Non-Civic Object Detected",
  "description": "This photo shows a NAME_OF_OBJECT. This is not public civic infrastructure. Please take a real photo of an outdoor municipal problem.",
  "department": "None"
}

STEP 3: IS THE CIVIC OBJECT INTACT AND UNDAMAGED?
If the real-world outdoor scene shows intact public infrastructure in good condition with NO visible failure, fallen pole, hanging wires, broken light, burst pipe, overflow, garbage dump, or road damage:
Return JSON:
{
  "visible_objects": "list what is visible",
  "is_screen_or_monitor_photo": false,
  "primary_hazard": "none",
  "category": "Invalid",
  "rejection_reason": "NO_DAMAGE_DETECTED",
  "detected_object": "NAME_OF_ASSET",
  "title": "No Damage Detected",
  "description": "The NAME_OF_ASSET appears to be in good physical condition with no visible damage. No municipal repair action is required.",
  "department": "None"
}

STEP 4: CLASSIFY ACTIVE CIVIC DAMAGE (GROUNDED IN VISIBLE OBJECTS)
CRITICAL CLASSIFICATION RULES (FOLLOW STRICT PRIORITY ORDER):
1. "Electricity": Downed/tilted/snapped electric or wooden utility poles, fallen transformers, hanging or snapped power lines, overhead wires near the ground, exposed electrical junction boxes. NOTE: Even if an electric pole, transformer, or wires have fallen ONTO a road/street, you MUST choose "Electricity", NOT "Road"!
2. "Street Light": Broken, bent, fallen, or non-working streetlamp post or luminaire fixture (without utility transformer/power-line collapse).
3. "Water": Burst water supply main, leaking municipal water pipe, gushing clean water leak.
4. "Sanitary": Overflowing sewage drain, clogged gutter, open manhole, stagnant wastewater flood.
5. "Garbage": Piles of trash, overflowing municipal garbage bin, solid waste dumping.
6. "Road": Potholes, cracked asphalt, broken concrete pavement, or road surface collapse (ONLY when road surface damage itself is the problem, NOT when a utility pole/wire sits on a wet road).

Category MUST be exactly one of: "Electricity", "Street Light", "Water", "Sanitary", "Garbage", "Road".
Return JSON:
{
  "visible_objects": "comma-separated list of major physical objects visible in the scene",
  "is_screen_or_monitor_photo": false,
  "primary_hazard": "exact name of the main damaged infrastructure (e.g. Downed Electric Pole & Transformer, Pothole, Garbage Pile)",
  "category": "EXACT_CATEGORY",
  "rejection_reason": "NONE",
  "detected_object": "SHORT_NAME_OF_ISSUE",
  "title": "Civic Issue Detected",
  "description": "Detailed 2-3 sentence description of the actual damaged infrastructure visible (mentioning poles, transformers, wires, pipes, waste, or pavement accurately), safety hazard, and required municipal attention.",
  "department": "APPROPRIATE_DEPARTMENT"
}

CRITICAL: Output ONLY the single raw JSON object. Start your response IMMEDIATELY with { and end with }.`;

    const parseAnalysisResponse = (rawText) => {
      let parsed = null;
      if (typeof rawText === 'object' && rawText !== null) {
        parsed = rawText;
      } else {
        const cleaned = String(rawText || '').replace(/```json/gi, '').replace(/```/g, '').trim();
        const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('Classifier response did not contain valid JSON');
        parsed = JSON.parse(jsonMatch[0]);
      }

      if (parsed.description) {
        parsed.description = String(parsed.description)
          .replace(/\[insert object name[^\]]*\]/gi, parsed.detected_object || 'this item')
          .replace(/\[object name\]/gi, parsed.detected_object || 'this item')
          .replace(/NAME_OF_OBJECT/g, parsed.detected_object || 'this item')
          .replace(/NAME_OF_ASSET/g, parsed.detected_object || 'this infrastructure');
      }

      const validCategories = ['Road', 'Garbage', 'Water', 'Sanitary', 'Street Light', 'Electricity'];
      const isKnownCivic = parsed.category && validCategories.includes(parsed.category);
      const screenDetected =
        parsed.is_screen_or_monitor_photo === true ||
        parsed.rejection_reason === 'SCREEN_OR_BLURRY';

      if (screenDetected) {
        parsed.category = 'Invalid';
        parsed.department = 'None';
        parsed.rejection_reason = 'SCREEN_OR_BLURRY';
        parsed.title = parsed.title || 'Unclear or Screen Photo';
        if (!parsed.description || !/screen|monitor|blurry|printed|display|watermark/i.test(parsed.description)) {
          parsed.description = 'This photo appears to be taken from a screen, monitor, or is too blurry. Please capture a real, direct photo at the physical outdoor site.';
        }
      } else if (!isKnownCivic || parsed.category === 'Invalid') {
        parsed.category = 'Invalid';
        parsed.department = 'None';
        if (!parsed.rejection_reason) {
          const descLower = (parsed.description || '').toLowerCase();
          if (descLower.includes('screen') || descLower.includes('monitor') || descLower.includes('laptop') || descLower.includes('display') || descLower.includes('blurry') || descLower.includes('pitch black') || descLower.includes('dark')) {
            parsed.rejection_reason = 'SCREEN_OR_BLURRY';
          } else if (descLower.includes('good condition') || descLower.includes('no visible damage') || descLower.includes('no damage') || descLower.includes('no problem') || descLower.includes('intact')) {
            parsed.rejection_reason = 'NO_DAMAGE_DETECTED';
          } else {
            parsed.rejection_reason = 'NON_CIVIC_OBJECT';
          }
        }
        if (!parsed.title) {
          if (parsed.rejection_reason === 'NO_DAMAGE_DETECTED') parsed.title = 'No Damage Detected';
          else if (parsed.rejection_reason === 'SCREEN_OR_BLURRY' || parsed.rejection_reason === 'BLURRY_OR_DARK') parsed.title = 'Unclear or Screen Photo';
          else parsed.title = 'Non-Civic Object Detected';
        }
      } else {
        parsed = normalizeCivicClassification(parsed);
      }
      return parsed;
    };

    let data = null;

    // 1. Primary: Gemini 3.5 Flash
    if (geminiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: geminiKey });
        const resp = await ai.models.generateContent({
          model: 'gemini-3.5-flash',
          contents: [
            { text: promptText },
            { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
          ],
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        });
        data = parseAnalysisResponse(resp.text);
      } catch (gemErr) {
        console.warn('Gemini citizen image analysis failed, trying Cloudflare fallback:', gemErr.message);
      }
    }

    // 2. Fallback: Cloudflare Llama 4 Scout 17B Vision
    if (!data && accountId && apiToken) {
      for (let attempt = 1; attempt <= 2 && !data; attempt++) {
        try {
          const cfResp = await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-4-scout-17b-16e-instruct`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: promptText },
                      { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Image}` } },
                    ],
                  },
                ],
                max_tokens: 600,
                temperature: 0.1,
              }),
            }
          );
          if (!cfResp.ok) throw new Error(`Cloudflare API Error: ${await cfResp.text()}`);
          const dataResp = await cfResp.json();
          if (!dataResp.success) throw new Error(JSON.stringify(dataResp.errors));
          const content =
            dataResp.result?.choices?.[0]?.message?.content ??
            dataResp.result?.response;
          data = parseAnalysisResponse(content);
        } catch (cfErr) {
          console.error(`Cloudflare citizen AI attempt ${attempt} failed:`, cfErr.message);
          if (attempt < 2) await sleep(1500);
        }
      }
    }

    if (!data) {
      return res.json({
        category: 'Invalid',
        rejection_reason: 'SERVER_ERROR',
        title: 'Analysis Unavailable',
        description: 'Could not clearly analyze this image. Please ensure good lighting and take a clear, direct photo of the physical civic issue.',
        department: 'None',
      });
    }

    res.json(data);
  } catch (err) {
    console.error("Route Error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Submit a new report
// /reports: to handle client requests for /reports and it processes the request to interact with database/AI and returns a response
app.post('/reports', authenticateToken, upload.single('image'), async (req, res) => {
  const { category, description, department, lat, lng, address } = req.body;
  const imageUrl = req.file ? req.file.path : null; // Cloudinary URL
  const userId = req.user.userId;

  const parsedLat = lat !== undefined && lat !== null && lat !== '' ? parseFloat(lat) : null;
  const parsedLng = lng !== undefined && lng !== null && lng !== '' ? parseFloat(lng) : null;
  const validCoords = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && !(parsedLat === 0 && parsedLng === 0);

  try {
    // Geo-fence Deduplication Check (50 meters)
    if (validCoords) {
      const radiusKm = 0.05; // 50 meters
      const query = `
        SELECT r.id, u.name 
        FROM reports r
        JOIN users u ON r.user_id = u.id
        WHERE r.status != 'Solved' 
          AND r.category = $1
          AND r.lat IS NOT NULL AND r.lng IS NOT NULL
          AND (
            6371 * acos(
              LEAST(1.0, GREATEST(-1.0,
                cos(radians($2::double precision)) * cos(radians(r.lat::double precision)) *
                cos(radians(r.lng::double precision) - radians($3::double precision)) +
                sin(radians($2::double precision)) * sin(radians(r.lat::double precision))
              ))
            )
          ) < $4
        LIMIT 1
      `;
      const duplicateRes = await db.query(query, [category, parsedLat, parsedLng, radiusKm]);
      if (duplicateRes.rows.length > 0) {
        const existingUserName = duplicateRes.rows[0].name || 'another user';
        return res.status(409).json({ 
          error: `A ${category} complaint has already been registered near this exact location by ${existingUserName}.` 
        });
      }
    }

    const assignedDistrict = req.body.district || detectDistrict(address, validCoords ? parsedLat : null, validCoords ? parsedLng : null);
    const assignedDepartment = CATEGORY_TO_DEPARTMENT[category] || department || 'Municipal Corporation (Road Maintenance)';

    const result = await db.query(
      `INSERT INTO reports (user_id, category, description, department, lat, lng, address, image_url, district) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [req.user.userId, category, description, assignedDepartment, validCoords ? parsedLat : null, validCoords ? parsedLng : null, address, imageUrl, assignedDistrict]
    );
    
    // Instantly reward 20 coins for submitting a new problem
    await db.query(`UPDATE users SET points = points + 20 WHERE id = $1`, [req.user.userId]);
    await sendPushNotification(
      req.user.userId,
      'Issue Reported! 📝',
      `Ticket #${result.rows[0].id} (${category}) logged in ${assignedDistrict}. You earned +20 Civic Points!`,
      { reportId: result.rows[0].id, type: 'submitted' }
    );

    clearCache(); // Invalidate cache on new report
    res.status(201).json({ message: 'Report submitted successfully. You earned +20 Civic Points!', reportId: result.rows[0].id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark a report as Completed by the user
// /reports/:id/complete: to handle client requests for /reports/:id/complete and it processes the request to interact with database/AI and returns a response
app.put('/reports/:id/complete', authenticateToken, async (req, res) => {
  const reportId = req.params.id;
  const userId = req.user.userId;
  try {
    const result = await db.query(
      `UPDATE reports SET status = 'Solved', solved_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 RETURNING assigned_staff_id, category`,
      [reportId, userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Report not found or not authorized' });
    
    // Add 40 civic points (as requested by user)
    await db.query(`UPDATE users SET points = points + 40 WHERE id = $1`, [userId]);
    await sendPushNotification(
      userId,
      'Issue Solved! 🎉',
      `Ticket #${reportId} verified! You earned +40 Civic Points for keeping your community safe.`,
      { reportId: Number(reportId), type: 'solved' }
    );

    // Notify assigned agent that citizen confirmed resolution
    const staffId = result.rows[0].assigned_staff_id;
    if (staffId) {
      await sendAgentPushNotification(
        staffId,
        'Citizen Verified! ✅',
        `Ticket #${reportId} (${result.rows[0].category || 'Civic'}) was confirmed as Solved by the citizen.`,
        { reportId: Number(reportId), type: 'solved' }
      );
    }

    clearCache();
    res.json({ message: 'Report marked as completed successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Reopen a report by the user
// /reports/:id/reopen: to handle client requests for /reports/:id/reopen and it processes the request to interact with database/AI and returns a response
app.put('/reports/:id/reopen', authenticateToken, async (req, res) => {
  const reportId = req.params.id;
  const userId = req.user.userId;
  try {
    const result = await db.query(
      `UPDATE reports SET status = 'In Progress', resolution_image_url = NULL WHERE id = $1 AND user_id = $2 RETURNING assigned_staff_id, category, address`,
      [reportId, userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Report not found or not authorized' });
    
    // Notify the assigned agent that the issue was reopened
    const staffId = result.rows[0].assigned_staff_id;
    if (staffId) {
      await sendAgentPushNotification(
        staffId,
        'Issue Reopened ⚠️',
        `Citizen reopened Task #${reportId} (${result.rows[0].category || 'Civic'}). Please revisit and re-verify.`,
        { reportId: Number(reportId), type: 'reopened' }
      );
    }
    
    clearCache();
    res.json({ message: 'Report reopened successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin: Manually assign staff to a report
// /admin/reports/:id/assign: to handle client requests for /admin/reports/:id/assign and it processes the request to interact with database/AI and returns a response
app.put('/admin/reports/:id/assign', async (req, res) => {
  const { staff_id } = req.body;
  try {
    const result = await db.query(
      `UPDATE reports SET assigned_staff_id = $1, status = 'In Progress', progress_at = CURRENT_TIMESTAMP, reviewed_at = COALESCE(reviewed_at, CURRENT_TIMESTAMP) WHERE id = $2 RETURNING id, user_id, category, address`,
      [staff_id, req.params.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Report not found' });

    const rep = result.rows[0];
    const staffInfo = await db.query(`SELECT name FROM staff WHERE id = $1`, [staff_id]);
    const staffName = staffInfo.rows[0]?.name || 'Municipal Staff';

    // 1. Notify the assigned Field Agent
    await sendAgentPushNotification(
      staff_id,
      'New Assignment 📋',
      `Task #${rep.id}: ${rep.category} issue at ${rep.address || 'assigned location'}`,
      { reportId: rep.id, type: 'assigned' }
    );

    // 2. Notify the Citizen in real time
    if (rep.user_id) {
      await sendPushNotification(
        rep.user_id,
        'Officer Dispatched! 👷',
        `Agent ${staffName} has been assigned to your #${rep.id} ${rep.category} complaint.`,
        { reportId: rep.id, type: 'assigned' }
      );
    }
    
    clearCache(); // Invalidate cache on update! This fixes the assignment bug!
    res.json({ message: 'Staff assigned successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Change Password Route
// /change-password: to handle client requests for /change-password and it processes the request to interact with database/AI and returns a response
app.put('/change-password', authenticateToken, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both passwords required' });

  try {
    const result = await db.query('SELECT password FROM users WHERE id = $1', [req.user.userId]);
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: 'User not found' });

    const isValid = await bcrypt.compare(currentPassword, row.password);
    if (!isValid) return res.status(400).json({ error: 'Incorrect current password' });

    const hashedNew = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password = $1 WHERE id = $2', [hashedNew, req.user.userId]);
    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// Auto-assign staff to complaints older than 3 days (long-running server only, skip in serverless)
if (!process.env.VERCEL && require.main === module) {
  setInterval(async () => {
    try {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
      const result = await db.query(`SELECT id, user_id, category, address, department FROM reports WHERE assigned_staff_id IS NULL AND created_at < $1`, [threeDaysAgo]);
      const rows = result.rows;
      if (!rows || rows.length === 0) return;

      for (const report of rows) {
        const staffResult = await db.query(`SELECT id, name FROM staff WHERE department = $1`, [report.department]);
        const staffRows = staffResult.rows;
        if (!staffRows || staffRows.length === 0) continue;
        
        const randomStaff = staffRows[Math.floor(Math.random() * staffRows.length)];
        await db.query(`UPDATE reports SET assigned_staff_id = $1, status = 'In Progress', progress_at = CURRENT_TIMESTAMP WHERE id = $2`, [randomStaff.id, report.id]);
        await sendAgentPushNotification(
          randomStaff.id,
          'Auto-Assigned Task 📋',
          `Task #${report.id}: ${report.category} issue at ${report.address || 'assigned location'}`,
          { reportId: report.id, type: 'assigned' }
        );
        if (report.user_id) {
          await sendPushNotification(
            report.user_id,
            'Officer Dispatched! 👷',
            `Agent ${randomStaff.name} has been auto-assigned to your #${report.id} ${report.category} complaint.`,
            { reportId: report.id, type: 'assigned' }
          );
        }
        console.log(`Auto-assigned staff ${randomStaff.id} to report ${report.id} after 3 days.`);
      }
    } catch (err) {
      console.error('Error auto-assigning staff:', err);
    }
  }, 60000); // Check every minute
}

// Serve the Admin Dashboard
app.use(express.static(path.join(__dirname, '../admin-web/dist')));

// Render Keep-Alive Ping
// /ping: to handle client requests for /ping and it processes the request to interact with database/AI and returns a response
app.get('/ping', (req, res) => {
  res.send('pong');
});

// Serve frontend for any other route (SPA)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../admin-web/dist/index.html'), (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ error: 'Route not found' });
    }
  });
});

if (!process.env.VERCEL && require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;



