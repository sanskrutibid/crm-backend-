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
import { ALL_ACCESS_IDS } from '../roles/access-tree';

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

  /** Designation ke naam wala role dhoondo (capital/small ka farak nahi) */
  async findRoleNameForDesignation(designation: string): Promise<string | null> {
    const clean = (v: string) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const target = clean(designation);
    if (!target) return null;
    const roles = await this.rolesService.findAll();
    return roles.find((r) => clean(r.name) === target)?.name ?? null;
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

  // ================= OWNER / ROLE-BASED ACCESS =================

  isOwnerEmail(email: string): boolean {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return false;
    return (process.env.OWNER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .includes(clean);
  }

  /** 'data.leads.leads' -> ['data', 'data.leads', 'data.leads.leads'] (purane includes('data.leads') checks ke liye) */
  private withAncestors(ids: string[]): string[] {
    const out = new Set<string>();
    for (const id of ids) {
      const base = id.split('#')[0];
      const parts = base.split('.');
      for (let i = 1; i <= parts.length; i++) out.add(parts.slice(0, i).join('.'));
      out.add(id);
    }
    return Array.from(out);
  }

  /**
   * [CHANGED] Ab access employee se nahi, ROLE se aata hai.
   * SYNC rehta hai (purana code jaise leads-dashboard.service.ts bina badlav chalta hai):
   *   getTabAccess(user).includes('data.leads')  -> kaam karta hai
   * Owner -> sab kuch. Baaki -> role ka cached access (30 sec / role save par refresh).
   */
  getTabAccess(user: UserDocument | null): string[] {
    if (!user) return [];
    if (this.isOwnerEmail(user.email)) return this.withAncestors(ALL_ACCESS_IDS);
    return this.withAncestors(this.rolesService.getCachedAccess(user.role));
  }

  /** DB se bilkul fresh (login / me-access / guard yahi use karte hain). Saaf ids, ancestors ke bina. */
  async getTabAccessFresh(user: UserDocument | null): Promise<string[]> {
    if (!user) return [];
    if (this.isOwnerEmail(user.email)) return [...ALL_ACCESS_IDS];
    return this.rolesService.getAccessByName(user.role);
  }

  /**
   * [NEW] DB se fresh access + ancestors ('data', 'data.leads' ...).
   * Sidebar / menu group-level ids se tab dikhata hai (e.g. 'data.leads', 'dashboard.todo'),
   * isliye login aur me/access dono ko SAME (ancestors ke saath) list milni chahiye.
   */
  async getTabAccessWithAncestors(user: UserDocument | null): Promise<string[]> {
    return this.withAncestors(await this.getTabAccessFresh(user));
  }

  /** Logged-in user ka fresh access (frontend har refresh par lata hai). */
  async getMyAccess(email: string) {
    const user = await this.findByEmail(email);
    return {
      isOwner: this.isOwnerEmail(email),
      role: user?.role || '',
      // [CHANGED] ancestors ke saath - pehle bina ancestors ke aati thi, isliye employee ke tabs gayab ho jaate the
      tabAccess: await this.getTabAccessWithAncestors(user),
    };
  }

  private employeeEmails(emp: EmployeeDocument): string[] {
    return [emp.officialEmail, emp.personalEmail]
      .filter(Boolean)
      .map((e) => String(e).toLowerCase().trim());
  }

  /** Access screen ka "Employees" tab: employee name + employee ID + abhi ka role. Owner list mein nahi aata. */
  async listEmployeesWithRole() {
    const employees = await this.employeeModel.find().sort({ employeeId: 1 }).exec();
    const result: any[] = [];

    for (const emp of employees) {
      const emails = this.employeeEmails(emp);
      if (emails.some((e) => this.isOwnerEmail(e))) continue;

      const user = await this.userModel.findOne({ email: { $in: emails } }).exec();
      result.push({
        employeeId: emp.employeeId,
        name: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
        designation: emp.designation || '',
        status: emp.status || 'Active',
        role: user?.role || '',
      });
    }
    return { employees: result };
  }

  /** Owner employee ko ek ROLE assign karta hai. Tabs us role se aate hain. */
  async setEmployeeRole(actorEmail: string, employeeId: string, roleName: string) {
    const role = await this.rolesService.findByName(String(roleName || '').trim());
    if (!role) throw new NotFoundException('Role not found');

    const emp = await this.employeeModel.findOne({ employeeId }).exec();
    if (!emp) throw new NotFoundException('Employee not found');

    const emails = this.employeeEmails(emp);
    const actor = String(actorEmail || '').toLowerCase().trim();
    if (emails.includes(actor)) {
      throw new ForbiddenException('You cannot change your own role.');
    }
    if (emails.some((e) => this.isOwnerEmail(e))) {
      throw new ForbiddenException('Owner access cannot be changed.');
    }

    let user = await this.userModel.findOne({ email: { $in: emails } }).exec();
    if (!user) {
      user = new this.userModel({
        email: emails[0],
        firstName: emp.firstName || 'Unknown',
        lastName: emp.lastName || '',
        role: role.name,
        customPermissions: new Map(),
      });
    } else {
      user.role = role.name;
    }
    await user.save();
    // designation aur role hamesha same rahein
    await this.employeeModel.updateOne({ _id: emp._id }, { designation: role.name }).exec();

    return { employeeId: emp.employeeId, role: user.role, tabAccess: await this.getTabAccessFresh(user) };
  }
}