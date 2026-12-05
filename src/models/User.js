import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

export const SUPERADMIN_EMPLOYEE_ID = 'SUPERADMIN-BOOTSTRAP';
export const ROLES = Object.freeze({ superadmin: 'superadmin', employee: 'employee' });
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
export const passwordMaxBytes = 72;
export const bcryptRounds = 12;

const userSchema = new mongoose.Schema({
  employeeId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
    maxlength: 64,
    match: /^[A-Z0-9][A-Z0-9_-]*$/u,
    default: () => `EMP-${randomUUID()}`,
  },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254, match: emailPattern },
  password: {
    type: String,
    required: true,
    select: false,
    minlength: 8,
    validate: (value) => Buffer.byteLength(value, 'utf8') <= passwordMaxBytes,
  },
  role: { type: String, enum: Object.values(ROLES), default: ROLES.employee, required: true },
  department: { type: String, trim: true, maxlength: 100 },
  designation: { type: String, trim: true, maxlength: 100 },
  phone: { type: String, trim: true, maxlength: 40 },
  address: { type: String, trim: true, maxlength: 500 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
  sessionVersion: { type: String, select: false },
}, {
  timestamps: true,
  optimisticConcurrency: true,
  autoIndex: false,
  toJSON: {
    transform(_document, result) {
      result.id = result._id.toString();
      delete result._id;
      delete result.__v;
      delete result.password;
      delete result.sessionVersion;
      return result;
    },
  },
});

userSchema.index({ role: 1, name: 1, _id: 1 });

userSchema.pre('save', async function () {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, bcryptRounds);
  }
  if (this.isModified('password') || this.isModified('role') || this.isModified('status')) {
    this.sessionVersion = randomUUID();
  }
});

export default mongoose.model('User', userSchema);
