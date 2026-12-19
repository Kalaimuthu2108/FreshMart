const crypto = require('crypto');

// Simple in-memory sessions for this single-server college demo.
const sessions = new Map();
const duration = 8 * 60 * 60 * 1000;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.RENDER === 'true',
  sameSite: 'lax',
  path: '/'
};

function tokenFrom(req) {
  const cookie = (req.headers.cookie || '').split(';')
    .map(part => part.trim()).find(part => part.startsWith('freshmart_session='));
  return cookie ? cookie.slice('freshmart_session='.length) : '';
}

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId: String(userId), expires: Date.now() + duration });
  res.cookie('freshmart_session', token, { ...cookieOptions, maxAge: duration });
}

function getUserId(req) {
  const token = tokenFrom(req);
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expires < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session.userId;
}

function endSession(req, res) {
  sessions.delete(tokenFrom(req));
  res.clearCookie('freshmart_session', cookieOptions);
}

setInterval(() => {
  for (const [token, session] of sessions) {
    if (session.expires < Date.now()) sessions.delete(token);
  }
}, duration).unref();

module.exports = { startSession, getUserId, endSession };