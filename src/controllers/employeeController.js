import mongoose from 'mongoose';
import User, { ROLES, SUPERADMIN_EMPLOYEE_ID } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';
import { readFields } from '../utils/readFields.js';

const personalFields = ['name', 'phone', 'address', 'password'];
const creationFields = [...personalFields, 'employeeId', 'email', 'department', 'designation'];
const managementFields = [...creationFields, 'status', 'role'];

function validateEmployeeId(employeeId) {
  if (employeeId?.trim().toUpperCase() === SUPERADMIN_EMPLOYEE_ID) {
    throw new HttpError(400, 'This employee ID is reserved.');
  }
}

function employeeFilter(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, 'Invalid account ID.');
  // Management routes target Employee accounts, including inactive ones.
  return { _id: id, role: ROLES.employee };
}

async function findEmployee(id) {
  const employee = await User.findOne(employeeFilter(id));
  if (!employee) throw new HttpError(404, 'Employee not found.');
  return employee;
}

function searchValue(value, field, maxLength) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new HttpError(400, `${field} must be a string of at most ${maxLength} characters.`);
  }
  return value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function positiveInteger(value, field, fallback, maximum) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/u.test(value) || Number(value) > maximum) {
    throw new HttpError(400, `${field} must be an integer between 1 and ${maximum}.`);
  }
  return Number(value);
}

export async function createEmployee(req, res) {
  const fields = readFields(req.body, creationFields);
  validateEmployeeId(fields.employeeId);
  const employee = await User.create({ ...fields, role: ROLES.employee });
  return res.status(201).json(employee);
}

export async function listEmployees(req, res) {
  const name = searchValue(req.query.name, 'name', 150);
  const search = searchValue(req.query.search, 'search', 150);
  const department = searchValue(req.query.department, 'department', 100);
  const limit = positiveInteger(req.query.limit, 'limit', 25, 100)  ;
  const page = positiveInteger(req.query.page, 'page', 1, 10000);
  const filter = { role: ROLES.employee };

  if (name) filter.name = new RegExp(name, 'i');
  if (department) filter.department = new RegExp(`^${department}$`, 'i');
  if (search) {
    const match = new RegExp(search, 'i');
    filter.$or = [{ name: match }, { department: match }];
  }

  const [employees, total] = await Promise.all([
    User.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  return res.json({ employees, total, page, limit });
}

export function getMe(req, res) {
  return res.json(req.user);
}

export async function updateMe(req, res) {
  // The verified token selects the account. Both roles can edit personal fields here.
  req.user.set(readFields(req.body, personalFields));
  const user = await req.user.save();
  return res.json(user);
}

export async function changeMyPassword(req, res) {
  const { newPassword } = readFields(req.body, ['newPassword']);
  req.user.set('password', newPassword);
  await req.user.save();
  return res.json({ message: 'Password changed. Sign in again.' });
}

export async function getEmployee(req, res) {
  const employee = await findEmployee(req.params.id);
  return res.json(employee);
}

export async function updateEmployee(req, res) {
  const fields = readFields(req.body, managementFields);
  validateEmployeeId(fields.employeeId);
  const employee = await findEmployee(req.params.id);
  employee.set(fields);
  const updatedEmployee = await employee.save();
  return res.json(updatedEmployee);
}

export async function deleteEmployee(req, res) {
  const employee = await User.findOneAndDelete(employeeFilter(req.params.id));
  if (!employee) throw new HttpError(404, 'Employee not found.');
  return res.json({ message: 'Employee deleted.' });
}
