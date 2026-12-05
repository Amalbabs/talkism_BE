import { Router } from 'express';
import {
  changeMyPassword, createEmployee, deleteEmployee, getEmployee, getMe, listEmployees, updateEmployee, updateMe,
} from '../controllers/employeeController.js';
import { authenticate, authorize } from '../middlewares/authMiddleware.js';
import { ROLES } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const superAdminOnly = authorize(ROLES.superadmin);
const selfService = authorize(ROLES.employee, ROLES.superadmin);

router.use(asyncHandler(authenticate));

// Resolve /me before /:id so both roles can use the self-service routes.
router.route('/me')
  .all(selfService)
  .get(asyncHandler(getMe))
  .put(asyncHandler(updateMe));
router.put('/me/password', selfService, asyncHandler(changeMyPassword));

router.route('/')
  .post(superAdminOnly, asyncHandler(createEmployee))
  .get(superAdminOnly, asyncHandler(listEmployees));
router.route('/:id')
  .get(superAdminOnly, asyncHandler(getEmployee))
  .put(superAdminOnly, asyncHandler(updateEmployee))
  .delete(superAdminOnly, asyncHandler(deleteEmployee));

export default router;
