import User, { ROLES, SUPERADMIN_EMPLOYEE_ID } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';

export async function seedSuperAdmin(email, password) {
  const superadmin = { role: ROLES.superadmin };
  if (await User.exists(superadmin)) return;

  if (!email?.trim() || !password) {
    throw new HttpError(500, 'Set SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD to create the first SuperAdmin.');
  }

  try {
    // The reserved unique employee ID makes concurrent startup attempts safe.
    await User.create({ ...superadmin, name: 'SuperAdmin', email, password, employeeId: SUPERADMIN_EMPLOYEE_ID });
  } catch (error) {
    if (error.code === 11000) {
      if (await User.exists(superadmin)) return;
      throw new HttpError(500, 'The SuperAdmin email or reserved employee ID is already in use.');
    }
    if (error.name === 'ValidationError') {
      throw new HttpError(500, 'The SuperAdmin email or password does not meet the account requirements.');
    }
    throw error;
  }
}
