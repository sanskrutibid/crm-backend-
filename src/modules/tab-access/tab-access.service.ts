import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, isValidObjectId } from 'mongoose';
import { Employee, EmployeeDocument } from '../employees/schemas/employee.schema';

@Injectable()
export class TabAccessService {
  constructor(
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
  ) {}

  isOwner(email: string): boolean {
    return (process.env.OWNER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
      .includes(String(email || '').trim().toLowerCase());
  }

  async getMine(email: string) {
    if (this.isOwner(email)) return { isOwner: true, tabs: [] as string[] };

    const clean = String(email || '').trim().toLowerCase();
    const employee = await this.employeeModel
      .findOne({ $or: [{ officialEmail: clean }, { personalEmail: clean }] })
      .collation({ locale: 'en', strength: 2 })
      .exec();

    const active = employee && employee.status === 'Active';
    return { isOwner: false, tabs: active ? employee.tabAccess || [] : [] };
  }

  async listEmployees() {
    const employees = await this.employeeModel
      .find({}, { employeeId: 1, firstName: 1, lastName: 1, status: 1, tabAccess: 1 })
      .sort({ firstName: 1 })
      .exec();

    return employees.map((e) => ({
      id: String(e._id),
      employeeId: e.employeeId,
      name: `${e.firstName} ${e.lastName || ''}`.trim(),
      status: e.status,
      tabs: e.tabAccess || [],
    }));
  }

  async save(id: string, tabs: unknown) {
    const list = Array.isArray(tabs)
      ? [...new Set(tabs.filter((t): t is string => typeof t === 'string'))]
      : [];

    const updated = isValidObjectId(id)
      ? await this.employeeModel
          .findByIdAndUpdate(id, { $set: { tabAccess: list } }, { new: true })
          .exec()
      : null;

    if (!updated) throw new NotFoundException('Employee not found');
    return { id, tabs: list };
  }
}