require('dotenv').config();
const nodemailer = require('nodemailer');
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: (process.env.EMAIL_USER || 'aicommunityproblemreporter@gmail.com').trim(),
    pass: (process.env.EMAIL_PASS || '').trim()
  }
});
transporter.sendMail({
  from: 'aicommunityproblemreporter@gmail.com',
  to: 'aicommunityproblemreporter@gmail.com',
  subject: 'Test',
  text: 'Test OTP'
}).then(info => console.log('Sent: ' + info.response)).catch(console.error);
