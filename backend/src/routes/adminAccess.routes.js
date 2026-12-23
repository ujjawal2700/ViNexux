import { employeeScheduleSchema } from '../validators/employeeSchedule.validator.js';
import { employeeWorkService } from '../services/employeeWork.service.js';
import { EmployeeWorkCredential } from '../models/EmployeeWorkCredential.js';
import { AUDIT_RETENTION_DAYS, retentionCutoff } from '../../../shared/dataRetention.js';
import { logQuery, buildAuditFilter, readableAuditLogs, auditLogsQuery, auditSummaryQuery } from '../services/auditReport.service.js';
import { generateAuditPdf, generateAuditExcel } from '../services/auditExport.service.js';
import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { PushDevice } from '../models/PushDevice.js';
import { OtpVerification } from '../models/OtpVerification.js';
import { AccessRole } from '../models/AccessRole.js';
import { AuditLog } from '../audit/audit.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { ADMIN_SECTIONS, isSuperAdmin } from '../../../shared/adminAccess.js';

const router = Router();
const fail = (message, status = 400) => { throw new AppError(message, status, 'VALIDATION_ERROR'); };
const parse = (schema, input) => { const result = schema.safeParse(input); if (!result.success) fail(result.error.issues.map(i => i.message).join('; ')); return result.data; };
const id = value => { if (!mongoose.isValidObjectId(value)) fail('Invalid record ID.'); return value; };
const reply = (res, data) => ApiResponse.success(res, 'Access control', data);
export const roleInput = z.object({
  name: z.string().trim().min(2).max(80), description: z.string().trim().max(300).default(''), isActive: z.boolean().default(true),
  workSchedule: employeeScheduleSchema.optional(),
  permissions: z.object(Object.fromEntries(ADMIN_SECTIONS.map(({ key }) => [key, ['orders', 'enquiries'].includes(key) ? z.object({ read: z.boolean(), write: z.boolean() }).strict().optional() : z.object({ read: z.boolean(), write: z.boolean() }).strict().default({ read: false, write: false })]))).strict(),
}).strict();
export const employeeInput = z.object({
  fullName: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254).toLowerCase(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number.'),
  password: z.string().min(8).max(72).optional(), accessRoleId: z.string().refine(mongoose.isValidObjectId, 'Choose a valid role.'),
  accountStatus: z.enum(['active', 'blocked']).default('active'),
}).strict();
const editableEmployee = employeeInput.extend({ password: z.string().min(8).max(72).optional() });
const publicEmployee = user => { const value = user.toObject ? user.toObject() : { ...user }; delete value.passwordHash; return value; };
router.use(authenticate);
router.get('/self', asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') fail('Admin access required.', 403);
  reply(res, { access: { role: 'admin', ...req.adminAccess }, sections: ADMIN_SECTIONS });
}));
// Own presentation preference only; never modifies role permissions.
router.get('/self/sidebar', asyncHandler(async(req,res)=>{
 if(req.user.role!=='admin')fail('Admin access required.',403);
 reply(res,{order:req.user.sidebarOrder||[]});
}));
router.put('/self/sidebar', asyncHandler(async(req,res)=>{
 if(req.user.role!=='admin')fail('Admin access required.',403);
 const {order}=parse(z.object({order:z.array(z.object({label:z.string().max(100),paths:z.array(z.string().max(200)).max(100)}).strict()).max(30)}).strict(),req.body);
 await User.updateOne({_id:req.user._id},{$set:{sidebarOrder:order}});
 reply(res,{order});
}));
router.use((req, res, next) => { if (!isSuperAdmin(req.user)) return next(new AppError('Only a super admin can manage access or view the logbook.', 403, 'FORBIDDEN')); next(); });
router.get('/roles', asyncHandler(async (req, res) => {
  reply(res, { roles: await AccessRole.find().sort({ name: 1 }).lean(), sections: ADMIN_SECTIONS });
}));
router.post('/roles', asyncHandler(async (req, res) => {
  const data = parse(roleInput, req.body);
  const role = await AccessRole.create({ ...data, createdBy: req.user._id });
  reply(res, { role });
}));
router.put('/roles/:id', asyncHandler(async (req, res) => {
  const data = parse(roleInput, req.body);
  const role = await mongoose.connection.transaction(async session => {
    const current = await AccessRole.findById(id(req.params.id)).session(session);
    if (!current) fail('Role not found.', 404);
    const changed = data.workSchedule && JSON.stringify(current.workSchedule) !== JSON.stringify(data.workSchedule);
    const disabled = current.isActive && !data.isActive && current.workSchedule?.enabled;
    Object.assign(current, data);
    if (changed) current.workScheduleRevision = (current.workScheduleRevision || 0) + 1;
    await current.save({ session });
    if (changed || disabled) {
      const employees = await User.find({ role: 'admin', isEmployee: true, accessRoleId: current._id }).select('_id').session(session);
      await employeeWorkService.invalidate(employees.map(user => user._id), session);
    }
    return current;
  });
  role.$session(null); reply(res, { role });
}));
const assignedEmployees = (roleId, session = null) => User.find({ isEmployee: true, accessRoleId: roleId })
  .select('fullName email phone accountStatus accessRoleId').sort({ fullName: 1, _id: 1 }).session(session).lean();
router.get('/roles/:id/assignments', asyncHandler(async (req, res) => {
  const roleId = id(req.params.id);
  if (!await AccessRole.exists({ _id: roleId })) fail('Role not found.', 404);
  reply(res, { employees: await assignedEmployees(roleId) });
}));
router.delete('/roles/:id', asyncHandler(async (req, res) => {
  const roleId = id(req.params.id);
  await mongoose.connection.transaction(async session => {
    // Assignments acquire the same role lock, preventing deletion/assignment races.
    const role = await AccessRole.findOneAndUpdate({ _id: roleId }, { $inc: { __v: 1 } }, { session });
    if (!role) fail('Role not found.', 404);
    const employees = await assignedEmployees(roleId, session);
    if (employees.length) throw new AppError('These employees are associated with this role. First change their role to delete this role.',
      409, 'ROLE_IN_USE', employees.map(employee => ({ ...employee, type: 'employee' })));
    await AccessRole.deleteOne({ _id: roleId }, { session });
  });
  reply(res, { deleted: true });
}));
router.get('/employees', asyncHandler(async (req, res) => {
  const query = parse(z.object({ page: z.coerce.number().int().min(1).default(1), search: z.string().max(100).default('') }), req.query);
  const filter = { role: 'admin', isEmployee: true };
  if (query.search) { const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); filter.$or = ['fullName', 'email', 'phone'].map(key => ({ [key]: regex })); }
  const [employees, total] = await Promise.all([User.find(filter).populate('accessRoleId', 'name isActive workSchedule').sort({ createdAt: -1 }).skip((query.page - 1) * 25).limit(25).lean(), User.countDocuments(filter)]);
  reply(res, { employees: employees.map(publicEmployee), total, page: query.page, pages: Math.ceil(total / 25) });
}));
router.post('/employees/:id/daily-password', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  reply(res, await employeeWorkService.reveal(id(req.params.id)));
}));
router.get('/employees/:id', asyncHandler(async (req, res) => {
  const employee = await User.findOne({ _id: id(req.params.id), role: 'admin', isEmployee: true }).populate('accessRoleId', 'name isActive workSchedule').lean();
  if (!employee) fail('Employee not found.', 404);
  res.set('Cache-Control', 'private, no-store');
  reply(res, { user: publicEmployee(employee) });
}));
router.post('/employees', asyncHandler(async (req, res) => {
  const { password, ...data } = parse(employeeInput, req.body);
  const assignedRole = await AccessRole.findById(data.accessRoleId).lean();
  if (!assignedRole?.workSchedule?.enabled && !password) fail('Set an initial password for an unscheduled employee.');
  const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;
  const employee = await mongoose.connection.transaction(async session => {
    if (!await AccessRole.findOneAndUpdate({ _id: data.accessRoleId, isActive: true }, { $inc: { __v: 1 } }, { session })) fail('Choose an active role.');
    const [created] = await User.create([{ ...data, name: data.fullName, role: 'admin', isEmployee: true,
      passwordHash, status: data.accountStatus, isPhoneVerified: true, isEmailVerified: true, createdBy: req.user._id }], { session });
    return created;
  });
  employee.$session(null);
  reply(res, { employee: publicEmployee(employee) });
}));
router.put('/employees/:id', asyncHandler(async (req, res) => {
  const { password, ...data } = parse(editableEmployee, req.body);
  if (!await AccessRole.exists({ _id: data.accessRoleId, isActive: true })) fail('Choose an active role.');
  const employee = await User.findOne({ _id: id(req.params.id), role: 'admin', isEmployee: true });
  if (!employee) fail('Employee not found.', 404);
  const roleChanged = String(employee.accessRoleId) !== String(data.accessRoleId);
  const restored = employee.accountStatus === 'blocked' && data.accountStatus === 'active';
  const assignedRole = await AccessRole.findById(data.accessRoleId).lean();
  if (password && assignedRole?.workSchedule?.enabled) fail('Daily passwords are generated automatically for this role.');
  Object.assign(employee, data, { name: data.fullName, status: data.accountStatus });
  if (password) employee.passwordHash = await bcrypt.hash(password, 12);
  try {
    await mongoose.connection.transaction(async session => {
      if (!await AccessRole.findOneAndUpdate({ _id: data.accessRoleId, isActive: true }, { $inc: { __v: 1 } }, { session })) fail('Choose an active role.');
      if (roleChanged || data.accountStatus === 'blocked') await employeeWorkService.invalidate([employee._id], session);
      if (roleChanged || restored) await EmployeeWorkCredential.deleteMany({ userId: employee._id, discardedAt: { $ne: null } }, { session });
      await employee.save({ session });
      if (password || data.accountStatus === 'blocked') await Session.updateMany({ userId: employee._id, isActive: true },
        { $set: { isActive: false, revokedAt: new Date() } }, { session });
    });
  } finally { employee.$session(null); }
  reply(res, { employee: publicEmployee(employee) });
}));
router.delete('/employees/:id', asyncHandler(async (req, res) => {
  const employeeId = id(req.params.id);
  if (String(employeeId) === String(req.user._id)) fail('You cannot delete your own account.', 403);
  await mongoose.connection.transaction(async session => {
    const employee = await User.findOne({ _id: employeeId, role: 'admin', isEmployee: true }).session(session);
    if (!employee) fail('Employee not found.', 404);
    await Session.deleteMany({ userId: employee._id }, { session });
    await EmployeeWorkCredential.deleteMany({ userId: employee._id }, { session });
    await PushDevice.deleteMany({ userId: employee._id }, { session });
    await OtpVerification.deleteMany({ identifier: { $in: [employee.email, employee.phone].filter(Boolean) } }, { session });
    await User.deleteOne({ _id: employee._id, role: 'admin', isEmployee: true }, { session });
    // Keep roles, historical work and audit records; deleting a login never deletes its work.
  });
  reply(res, { deleted: true });
}));
router.get('/logs/export', asyncHandler(async (req, res) => {
  const query = logQuery.parse(req.query);
  const format = z.enum(['pdf', 'xlsx']).parse(req.query.format);
  const filter = buildAuditFilter(query);
  const raw = await auditLogsQuery(filter).limit(1001).lean();
  if (raw.length > 1000) throw new AppError('This report has more than 1,000 entries. Narrow the dates, time window or other filters and export again. No partial report was generated.', 413, 'REPORT_TOO_LARGE');
  const logs = await readableAuditLogs(raw);
  const buffer = await (format === 'pdf' ? generateAuditPdf(logs, query) : generateAuditExcel(logs, query));
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="vinexus-logbook-${new Date().toISOString().slice(0, 10)}.${format}"`);
  res.send(buffer);
}));
router.get('/logs', asyncHandler(async (req, res) => {
  const query = logQuery.parse(req.query);
  const filter = buildAuditFilter(query);
  const [raw, total] = await Promise.all([auditSummaryQuery(filter).skip((query.page - 1) * 25).limit(25).lean(), AuditLog.countDocuments(filter)]);
  reply(res, { logs: await readableAuditLogs(raw, { compact: true }), total, page: query.page, pages: Math.ceil(total / 25) });
}));
router.get('/logs/:id', asyncHandler(async (req, res) => {
  const log = await AuditLog.findById(id(req.params.id)).select('-attempted').lean();
  if (!log || !log.createdAt || new Date(log.createdAt) < retentionCutoff(AUDIT_RETENTION_DAYS)) fail('Log entry not found or outside the 30-day retention period.', 404);
  reply(res, { log: (await readableAuditLogs([log]))[0] });
}));
router.use((error, req, res, next) => { if (error.code === 11000) return next(new AppError('That name, email, or phone number is already in use.', 409, 'CONFLICT')); next(error); });
export default router;
