import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import { Employee, EmployeeDocument } from '../employees/schemas/employee.schema';
import { RolesService } from '../roles/roles.service';

// Permission screen ke modules aur sub-modules. Frontend ke permission-modules.ts se same hone chahiye.
export const PERMISSION_MODULES: Record<string, string[]> = {
  dashboard: ['home', 'todo', 'geo'],
  data: ['contacts', 'leads', 'opportunities', 'properties', 'projects', 'sitevisit'],
  marketing: ['templates', 'campaigns'],
  office: ['agreements', 'documents', 'reports'],
  comm: ['mailbox', 'messages'],
  control: ['security', 'audit', 'setup'],
  admin: [
    'dashboard',
    'employee',
    'attendance',
    'leave',
    'payroll',
    'document',
    'assist',
    'holidays',
  ],
};

// e.g. "data.leads"
export const ALL_PERMISSION_IDS: string[] = Object.entries(PERMISSION_MODULES).flatMap(
  ([mod, subs]) => subs.map((sub) => `${mod}.${sub}`),
);

// Mongoose Map keys mein '.' allowed nahi hai, isliye "data.leads" -> "tab_data__leads"
const toKey = (id: string) => 'tab_' + id.replace('.', '__');

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    private readonly rolesService: RolesService,
  ) {}

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase().trim() }).exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async create(userData: any): Promise<UserDocument> {
    const cleanEmail = userData.email!.toLowerCase().trim();
    const existingUser = await this.findByEmail(cleanEmail);
    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }
    const newUser = new this.userModel({
      ...userData,
      email: cleanEmail,
      customPermissions: userData.customPermissions
        ? new Map(Object.entries(userData.customPermissions))
        : new Map(),
    });
    return newUser.save();
  }

  async findAll(): Promise<any[]> {
    const users = await this.userModel.find().exec();
    const results: any[] = [];
    for (const user of users) {
      const userObj = user.toJSON();
      const effectivePermissions = await this.getEffectivePermissionsForUser(user);
      results.push({
        ...userObj,
        effectivePermissions,
      });
    }
    return results;
  }

  async update(id: string, updateData: any): Promise<any | null> {
    const user = await this.userModel.findById(id).exec();
    if (!user) return null;

    if (updateData.email) user.email = updateData.email;
    if (updateData.firstName) user.firstName = updateData.firstName;
    if (updateData.lastName !== undefined) user.lastName = updateData.lastName;
    if (updateData.role) user.role = updateData.role;
    if (updateData.isActive !== undefined) user.isActive = updateData.isActive;

    if (updateData.password) {
      user.password = updateData.password;
    }

    if (updateData.customPermissions) {
      user.customPermissions = new Map(Object.entries(updateData.customPermissions));
    }

    const saved = await user.save();
    const userObj = saved.toJSON();
    const effectivePermissions = await this.getEffectivePermissionsForUser(saved);
    return {
      ...userObj,
      effectivePermissions,
    };
  }

  async delete(id: string): Promise<void> {
    await this.userModel.findByIdAndDelete(id).exec();
  }

  async findAllAgents(): Promise<UserDocument[]> {
    const employees = await this.employeeModel.find({}, { personalEmail: 1 }).exec();
    const emails = employees.map(emp => emp.personalEmail.toLowerCase().trim());
    return this.userModel
      .find({
        email: { $in: emails },
        isActive: true,
      })
      .exec();
  }

  async getEffectivePermissionsForUser(user: UserDocument): Promise<Record<string, boolean>> {
    const roleDoc = await this.rolesService.findByName(user.role);
    const rolePermissions = roleDoc
      ? Object.fromEntries(roleDoc.permissions)
      : {};
    const customPermissions = user.customPermissions
      ? Object.fromEntries(user.customPermissions)
      : {};
    return { ...rolePermissions, ...customPermissions };
  }

  // ================= OWNER / TAB ACCESS =================

  isOwnerEmail(email: string): boolean {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return false;
    return (process.env.OWNER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .includes(clean);
  }

  /** User ko jin sub-modules ka access mila hai (owner ko sab). e.g. ['data.leads', 'office.reports'] */
  getTabAccess(user: UserDocument | null): string[] {
    if (!user) return [];
    if (this.isOwnerEmail(user.email)) return [...ALL_PERMISSION_IDS];
    const custom = user.customPermissions
      ? Object.fromEntries(user.customPermissions)
      : {};
    return ALL_PERMISSION_IDS.filter((id) => custom[toKey(id)] === true);
  }

  /** Logged-in user ka fresh access (frontend refresh ke liye). */
  async getMyAccess(email: string) {
    const user = await this.findByEmail(email);
    return {
      isOwner: this.isOwnerEmail(email),
      tabAccess: this.getTabAccess(user),
    };
  }

  private employeeEmails(emp: EmployeeDocument): string[] {
    return [emp.officialEmail, emp.personalEmail]
      .filter(Boolean)
      .map((e) => String(e).toLowerCase().trim());
  }

  /** Permission page ke liye: employees (employee ID ke saath) aur unka access. Owner list mein nahi aata. */
  async listEmployeesWithAccess() {
    const employees = await this.employeeModel.find().sort({ employeeId: 1 }).exec();
    const result: any[] = [];

    for (const emp of employees) {
      const emails = this.employeeEmails(emp);
      if (emails.some((e) => this.isOwnerEmail(e))) continue;

      const user = await this.userModel.findOne({ email: { $in: emails } }).exec();
      result.push({
        employeeId: emp.employeeId,
        name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
        role: emp.designation || 'Employee',
        status: emp.status || 'Active',
        tabAccess: this.getTabAccess(user),
      });
    }
    return { employees: result };
  }

  /** Owner jis employee ko jo sub-modules de, wahi save hote hain (baaki customPermissions safe rehte hain). */
  async setEmployeeTabAccess(actorEmail: string, employeeId: string, tabs: string[]) {
    if (!Array.isArray(tabs)) {
      throw new BadRequestException('tabs must be an array');
    }
    const invalid = tabs.filter((t) => !ALL_PERMISSION_IDS.includes(t));
    if (invalid.length) {
      throw new BadRequestException(`Invalid permissions: ${invalid.join(', ')}`);
    }

    const emp = await this.employeeModel.findOne({ employeeId }).exec();
    if (!emp) throw new NotFoundException('Employee not found');

    const emails = this.employeeEmails(emp);
    const actor = String(actorEmail || '').toLowerCase().trim();
    if (emails.includes(actor)) {
      throw new ForbiddenException('You cannot change your own permissions.');
    }
    if (emails.some((e) => this.isOwnerEmail(e))) {
      throw new ForbiddenException('Owner permissions cannot be changed.');
    }

    // Employee ne abhi tak login nahi kiya to user record yahin bana dete hain
    let user = await this.userModel.findOne({ email: { $in: emails } }).exec();
    if (!user) {
      user = new this.userModel({
        email: emails[0],
        firstName: emp.firstName || 'Unknown',
        lastName: emp.lastName || '',
        role: 'Agent/Broker',
        customPermissions: new Map(),
      });
    }

    const current = user.customPermissions
      ? Object.fromEntries(user.customPermissions)
      : {};
    for (const id of ALL_PERMISSION_IDS) {
      current[toKey(id)] = tabs.includes(id);
    }
    user.customPermissions = new Map(Object.entries(current));
    await user.save();

    return {
      employeeId: emp.employeeId,
      tabAccess: this.getTabAccess(user),
    };
  }
}
