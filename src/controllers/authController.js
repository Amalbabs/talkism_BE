import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User, { emailPattern, passwordMaxBytes } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';
import { readFields } from '../utils/readFields.js';

// Use the same bcrypt cost for an unknown email as for a real account.
const dummyHash = '$2b$12$y2AZbTVHs84.wKSkt6viY.ALwt/suzbLhgzeDEk/1J8Z5FVD7mxAC';

export async function login(req, res) {
  const { email, password } = readFields(req.body, ['email', 'password']);
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254 || !emailPattern.test(normalizedEmail)
    || !password || Buffer.byteLength(password, 'utf8') > passwordMaxBytes) {
    throw new HttpError(400, 'Provide a valid email and password.');
  }

  const user = await User.findOne({ email: normalizedEmail }).select('+password +sessionVersion');
  const passwordMatches = await bcrypt.compare(password, user?.password ?? dummyHash);
  if (!user || !passwordMatches || user.status !== 'active') {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const token = jwt.sign({ id: user.id, role: user.role, version: user.sessionVersion ?? null },
    req.app.locals.jwtSecret, { algorithm: 'HS256', expiresIn: '1h' });
  return res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}

