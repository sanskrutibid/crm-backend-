import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';

import { Model } from 'mongoose';

import {
  Employee,
  EmployeeDocument,
} from './schemas/employee.schema';

import { CreateEmployeeDto } from './dto/create-employee.dto';

import { UpdateEmployeeDto } from './dto/update-employee.dto';

import { UsersService } from '../users/users.service';

@Injectable()
export class EmployeesService {
  constructor(
    @InjectModel(Employee.name)
    private readonly employeeModel: Model<EmployeeDocument>,

    private readonly usersService: UsersService,
  ) {}

  generateCombinationEmployeeId(
    firstName: string,
    lastName: string,
    designation: string,
    dob: Date | string,
    joiningDate: Date | string,
    creationDate: Date = new Date(),
  ): string {
    const fn = (firstName || '').trim().toUpperCase();

    const ln = (lastName || '').trim().toUpperCase();

    const des = (designation || '').trim().toUpperCase();

    const fChar = fn ? fn.charAt(0) : 'X';

    const lChar = ln ? ln.charAt(0) : 'X';

    const dChar = des ? des.charAt(0) : 'X';

    let dobDay = '00';

    if (dob) {
      const d = new Date(dob);

      if (!isNaN(d.getTime())) {
        dobDay = String(d.getDate()).padStart(2, '0');
      }
    }

    let jdYearDigit = '0';

    if (joiningDate) {
      const d = new Date(joiningDate);

      if (!isNaN(d.getTime())) {
        jdYearDigit = String(d.getFullYear()).slice(-1);
      }
    }

    const docDay = String(creationDate.getDate()).padStart(2, '0');

    return `${fChar}${lChar}${dChar}${dobDay}${jdYearDigit}${docDay}`;
  }

  async generateUniqueCombinationId(
    baseId: string,
  ): Promise<string> {
    let uniqueId = baseId;

    let counter = 1;

    while (
      await this.employeeModel
        .findOne({ employeeId: uniqueId })
        .exec()
    ) {
      const suffix = String(counter);

      uniqueId =
        baseId.substring(0, 8 - suffix.length) + suffix;

      counter++;

      if (counter > 99) {
        break;
      }
    }

    return uniqueId;
  }

  async generateNextEmployeeId(queryParams?: {
    firstName?: string;
    lastName?: string;
    designation?: string;
    dob?: string;
    joiningDate?: string;
  }): Promise<string> {
    if (
      queryParams &&
      queryParams.firstName &&
      queryParams.lastName
    ) {
      const baseId = this.generateCombinationEmployeeId(
        queryParams.firstName,
        queryParams.lastName,
        queryParams.designation || '',
        queryParams.dob || '',
        queryParams.joiningDate || '',
        new Date(),
      );

      return this.generateUniqueCombinationId(baseId);
    }

    const lastEmployee = await this.employeeModel
      .findOne({}, { employeeId: 1 })
      .sort({ employeeId: -1 })
      .exec();

    if (!lastEmployee || !lastEmployee.employeeId) {
      return 'EMP001';
    }

    const match =
      lastEmployee.employeeId.match(/^EMP(\d+)$/);

    if (!match) {
      const numMatch =
        lastEmployee.employeeId.match(/\d+/);

      const nextNum = numMatch
        ? parseInt(numMatch[0], 10) + 1
        : 1;

      return `EMP${String(nextNum).padStart(3, '0')}`;
    }

    const nextIdNumber =
      parseInt(match[1], 10) + 1;

    return `EMP${String(nextIdNumber).padStart(3, '0')}`;
  }

  // ============================================================
  // [NEW] An employee must NEVER use the owner's email.
  // (Browser auto-fill used to put the owner's email in the form, which made
  //  the employee "login as the owner".)
  // ============================================================
  private assertNotOwnerEmail(email?: string): void {
    const clean = String(email || '').toLowerCase().trim();
    if (clean && this.usersService.isOwnerEmail(clean)) {
      throw new BadRequestException(
        `"${clean}" is the owner's own login email. Please enter the employee's own email id.`,
      );
    }
  }

  async create(
    createEmployeeDto: CreateEmployeeDto,
  ): Promise<EmployeeDocument> {
    this.assertNotOwnerEmail(createEmployeeDto.officialEmail);
    this.assertNotOwnerEmail(createEmployeeDto.personalEmail);

    // [NEW] emails are always saved trimmed + lowercase so the employee can log in with them
    if (createEmployeeDto.officialEmail)
      createEmployeeDto.officialEmail = createEmployeeDto.officialEmail.trim().toLowerCase();
    if (createEmployeeDto.personalEmail)
      createEmployeeDto.personalEmail = createEmployeeDto.personalEmail.trim().toLowerCase();

    if (
      createEmployeeDto.password &&
      createEmployeeDto.confirmPassword &&
      createEmployeeDto.password !==
        createEmployeeDto.confirmPassword
    ) {
      throw new BadRequestException(
        'Passwords do not match',
      );
    }

    const personalEmailClean =
      createEmployeeDto.personalEmail
        .toLowerCase()
        .trim();

    const officialEmailClean =
      createEmployeeDto.officialEmail
        ?.toLowerCase()
        .trim() || '';

    const existingByPersonalEmail =
      await this.employeeModel
        .findOne({
          personalEmail: personalEmailClean,
        })
        .exec();

    if (existingByPersonalEmail) {
      throw new ConflictException(
        'Employee with this personal email already exists',
      );
    }

    if (officialEmailClean) {
      const existingByOfficialEmail =
        await this.employeeModel
          .findOne({
            officialEmail: officialEmailClean,
          })
          .exec();

      if (existingByOfficialEmail) {
        throw new ConflictException(
          'Employee with this official email already exists',
        );
      }
    }

    let employeeId =
      createEmployeeDto.employeeId?.trim();

    if (!employeeId) {
      const baseId =
        this.generateCombinationEmployeeId(
          createEmployeeDto.firstName,
          createEmployeeDto.lastName,
          createEmployeeDto.designation,
          createEmployeeDto.dob,
          createEmployeeDto.joiningDate,
          new Date(),
        );

      employeeId =
        await this.generateUniqueCombinationId(
          baseId,
        );
    } else {
      const existingById =
        await this.employeeModel
          .findOne({ employeeId })
          .exec();

      if (existingById) {
        employeeId =
          await this.generateUniqueCombinationId(
            employeeId,
          );
      }
    }

    const newEmployee =
      new this.employeeModel({
        ...createEmployeeDto,

        employeeId,

        personalEmail: personalEmailClean,

        officialEmail: officialEmailClean,

        dob: new Date(createEmployeeDto.dob),

        joiningDate: new Date(
          createEmployeeDto.joiningDate,
        ),
      });

    const saved = await newEmployee.save();

    try {
      const emailToUse =
        officialEmailClean ||
        personalEmailClean;

      if (emailToUse) {
        const existingUser =
          await this.usersService.findByEmail(
            emailToUse,
          );

        if (!existingUser) {
          let userRole = 'Agent/Broker';

          const des = (
            saved.designation || ''
          )
            .trim()
            .toLowerCase();

          if (
            des.includes('super admin') ||
            des.includes('supper admin') ||
            des.includes('superadmin')
          ) {
            userRole = 'Super Admin';
          } else if (
            des.includes('admin')
          ) {
            userRole = 'Super Admin';
          } else if (
            des.includes('editor')
          ) {
            userRole = 'Editor';
          } else if (
            des.includes('client') ||
            des.includes('buyer')
          ) {
            userRole = 'Client/Buyer';
          }

          await this.usersService.create({
            email: emailToUse,

            firstName: saved.firstName,

            lastName: saved.lastName || '',

            role: userRole,

            password:
              createEmployeeDto.password ||
              'CrmUser123!',

            isActive:
              saved.status === 'Active',
          });
        }
      }
    } catch (err) {
      console.error(
        'Failed to auto-create user for employee:',
        err,
      );
    }

    return saved;
  }

  async findAll(): Promise<EmployeeDocument[]> {
    return this.employeeModel
      .find()
      .sort({ createdAt: -1 })
      .exec();
  }

  /*
   * ============================================================
   * EMPLOYEES FOR OPPORTUNITY SOURCE DROPDOWN
   * ============================================================
   *
   * This method reads employee records directly from MongoDB.
   *
   * It does NOT contain any manually entered employee names.
   *
   * It returns every employee except employees whose status is
   * explicitly "Inactive".
   *
   * Therefore:
   *
   * Active employee      -> returned
   * Missing status       -> returned
   * Inactive employee    -> not returned
   *
   * Endpoint:
   * GET /employees/source-options
   */
  async findSourceOptions(): Promise<
    {
      id: string;
      employeeId: string;
      firstName: string;
      lastName: string;
      fullName: string;
    }[]
  > {
    const employees =
      await this.employeeModel
        .find(
          {
            status: {
              $ne: 'Inactive',
            },
          },
          {
            firstName: 1,
            lastName: 1,
            employeeId: 1,
          },
        )
        .sort({
          firstName: 1,
        })
        .lean()
        .exec();

    console.log(
      '==========================================',
    );

    console.log(
      'EMPLOYEE SOURCE OPTIONS FROM DATABASE:',
    );

    console.log(
      'Total employees:',
      employees.length,
    );

    console.log(
      employees,
    );

    const sourceOptions =
      employees.map((employee: any) => {
        const firstName =
          employee.firstName || '';

        const lastName =
          employee.lastName || '';

        return {
          id: employee._id
            ? employee._id.toString()
            : '',

          employeeId:
            employee.employeeId || '',

          firstName,

          lastName,

          fullName:
            `${firstName} ${lastName}`.trim(),
        };
      });

    console.log(
      'FINAL EMPLOYEE SOURCE OPTIONS:',
    );

    console.log(
      sourceOptions,
    );

    console.log(
      '==========================================',
    );

    return sourceOptions;
  }

  async findOne(
    id: string,
  ): Promise<EmployeeDocument> {
    let employee: EmployeeDocument | null = null;

    if (
      id.match(/^[0-9a-fA-F]{24}$/)
    ) {
      employee =
        await this.employeeModel
          .findById(id)
          .exec();
    }

    if (!employee) {
      employee =
        await this.employeeModel
          .findOne({
            employeeId: id,
          })
          .exec();
    }

    if (!employee) {
      throw new NotFoundException(
        `Employee with identifier ${id} not found`,
      );
    }

    return employee;
  }

  async update(
    id: string,
    updateEmployeeDto: UpdateEmployeeDto,
  ): Promise<EmployeeDocument> {
    // [NEW] keep emails trimmed + lowercase on edit as well
    if (updateEmployeeDto.officialEmail)
      updateEmployeeDto.officialEmail = updateEmployeeDto.officialEmail.trim().toLowerCase();
    if (updateEmployeeDto.personalEmail)
      updateEmployeeDto.personalEmail = updateEmployeeDto.personalEmail.trim().toLowerCase();

    const employee =
      await this.findOne(id);

    const oldPersonalEmail =
      employee.personalEmail;

    const oldOfficialEmail =
      employee.officialEmail;

    // [NEW] owner's email can never be given to an employee
    if (
      updateEmployeeDto.officialEmail &&
      updateEmployeeDto.officialEmail.toLowerCase().trim() !== (oldOfficialEmail || '')
    ) {
      this.assertNotOwnerEmail(updateEmployeeDto.officialEmail);
    }
    if (
      updateEmployeeDto.personalEmail &&
      updateEmployeeDto.personalEmail.toLowerCase().trim() !== (oldPersonalEmail || '')
    ) {
      this.assertNotOwnerEmail(updateEmployeeDto.personalEmail);
    }

    if (updateEmployeeDto.personalEmail) {
      const emailLower =
        updateEmployeeDto.personalEmail
          .toLowerCase()
          .trim();

      if (
        emailLower !==
        employee.personalEmail
      ) {
        const existingByEmail =
          await this.employeeModel
            .findOne({
              personalEmail: emailLower,
            })
            .exec();

        if (existingByEmail) {
          throw new ConflictException(
            'Employee with this personal email already exists',
          );
        }

        employee.personalEmail =
          emailLower;
      }
    }

    if (updateEmployeeDto.officialEmail) {
      const officialLower =
        updateEmployeeDto.officialEmail
          .toLowerCase()
          .trim();

      if (
        officialLower !==
        employee.officialEmail
      ) {
        const existingByOfficial =
          await this.employeeModel
            .findOne({
              officialEmail: officialLower,
            })
            .exec();

        if (existingByOfficial) {
          throw new ConflictException(
            'Employee with this official email already exists',
          );
        }

        employee.officialEmail =
          officialLower;
      }
    } else if (
      updateEmployeeDto.officialEmail === ''
    ) {
      employee.officialEmail = '';
    }

    if (
      updateEmployeeDto.employeeId &&
      updateEmployeeDto.employeeId !==
        employee.employeeId
    ) {
      const existingById =
        await this.employeeModel
          .findOne({
            employeeId:
              updateEmployeeDto.employeeId,
          })
          .exec();

      if (existingById) {
        throw new ConflictException(
          `Employee with ID ${updateEmployeeDto.employeeId} already exists`,
        );
      }

      employee.employeeId =
        updateEmployeeDto.employeeId;
    }

    const {
      personalEmail,
      officialEmail,
      employeeId,
      dob,
      joiningDate,
      ...rest
    } = updateEmployeeDto;

    Object.assign(employee, rest);

    if (dob) {
      employee.dob = new Date(dob);
    }

    if (joiningDate) {
      employee.joiningDate =
        new Date(joiningDate);
    }

    const saved =
      await employee.save();

    try {
      const oldEmailToUse =
        (
          oldOfficialEmail ||
          oldPersonalEmail ||
          ''
        )
          .toLowerCase()
          .trim();

      const newEmailToUse =
        (
          saved.officialEmail ||
          saved.personalEmail ||
          ''
        )
          .toLowerCase()
          .trim();

      if (
        oldEmailToUse &&
        newEmailToUse
      ) {
        const existingUser =
          await this.usersService.findByEmail(
            oldEmailToUse,
          );

        let userRole = 'Agent/Broker';

        const des = (
          updateEmployeeDto.designation ||
          saved.designation ||
          ''
        )
          .trim()
          .toLowerCase();

        if (des) {
          if (
            des.includes('super admin') ||
            des.includes('supper admin') ||
            des.includes('superadmin')
          ) {
            userRole = 'Super Admin';
          } else if (
            des.includes('admin')
          ) {
            userRole = 'Super Admin';
          } else if (
            des.includes('editor')
          ) {
            userRole = 'Editor';
          } else if (
            des.includes('client') ||
            des.includes('buyer')
          ) {
            userRole = 'Client/Buyer';
          }
        }

        // [CHANGED] The login account of the OWNER is never touched/renamed by an
        // employee edit. Each employee keeps his own login account (his own email).
        const userForNewEmail =
          await this.usersService.findByEmail(newEmailToUse);

        const oldUserIsOwner =
          !!existingUser &&
          this.usersService.isOwnerEmail(existingUser.email);

        if (
          existingUser &&
          !oldUserIsOwner &&
          (!userForNewEmail ||
            userForNewEmail._id.toString() === existingUser._id.toString())
        ) {
          // normal case: same person, maybe new email / name / password
          await this.usersService.update(
            existingUser._id.toString(),
            {
              email: newEmailToUse,

              firstName: saved.firstName,

              lastName: saved.lastName || '',

              // role yahan overwrite nahi hota - role sirf owner
              // Admin Access screen se assign karta hai.

              isActive: saved.status === 'Active',

              ...(updateEmployeeDto.password
                ? { password: updateEmployeeDto.password }
                : {}),
            },
          );
        } else if (userForNewEmail) {
          // an account already exists for the new email -> just refresh its details
          if (!this.usersService.isOwnerEmail(userForNewEmail.email)) {
            await this.usersService.update(
              userForNewEmail._id.toString(),
              {
                firstName: saved.firstName,
                lastName: saved.lastName || '',
                isActive: saved.status === 'Active',
                ...(updateEmployeeDto.password
                  ? { password: updateEmployeeDto.password }
                  : {}),
              },
            );
          }
        } else {
          // no account for this email yet -> create a fresh one for this employee
          await this.usersService.create({
            email: newEmailToUse,

            firstName: saved.firstName,

            lastName: saved.lastName || '',

            role: userRole,

            isActive: saved.status === 'Active',

            password:
              updateEmployeeDto.password ||
              'CrmUser123!',
          });
        }
      }
    } catch (err) {
      console.error(
        'Failed to sync user details for employee update:',
        err,
      );
    }

    return saved;
  }

  async remove(
    id: string,
  ): Promise<{ deleted: boolean }> {
    const employee =
      await this.findOne(id);

    await this.employeeModel
      .findByIdAndDelete(employee._id)
      .exec();

    try {
      const emailToUse =
        (
          employee.officialEmail ||
          employee.personalEmail ||
          ''
        )
          .toLowerCase()
          .trim();

      if (emailToUse) {
        const existingUser =
          await this.usersService.findByEmail(
            emailToUse,
          );

        if (existingUser) {
          await this.usersService.delete(
            existingUser._id.toString(),
          );
        }
      }
    } catch (err) {
      console.error(
        'Failed to delete user for employee:',
        err,
      );
    }

    return {
      deleted: true,
    };
  }

  async findOneByEmail(
    email: string,
  ): Promise<EmployeeDocument | null> {
    const cleanEmail =
      email.toLowerCase().trim();

    return this.employeeModel
      .findOne({
        $or: [
          {
            personalEmail: cleanEmail,
          },
          {
            officialEmail: cleanEmail,
          },
        ],
      })
      .exec();
  }

  async updateStatus(
    id: string,
    status: string,
  ): Promise<EmployeeDocument> {
    const cleanStatus =
      status.trim();

    if (
      cleanStatus !== 'Active' &&
      cleanStatus !== 'Inactive'
    ) {
      throw new BadRequestException(
        'Status must be either Active or Inactive',
      );
    }

    return this.update(id, {
      status: cleanStatus,
    });
  }

  // ============================================================
  // [NEW] WORK LOCATION  (On Job / Off Job)
  // Only the owner can change it (controller uses OwnerGuard).
  // Employees can only READ their own value (getMyWorkLocation).
  // ============================================================
  static readonly WORK_LOCATIONS = ['On Job', 'Off Job'];

  /** Purani values (Office / Work From Home) ko naye naam par map karta hai. */
  static normalizeWorkLocation(value?: string): string {
    const v = String(value || '').trim().toLowerCase();
    if (v === 'off job' || v === 'work from home') return 'Off Job';
    return 'On Job';
  }

  async updateWorkLocation(
    id: string,
    workLocation: string,
  ): Promise<EmployeeDocument> {
    const clean = String(workLocation || '').trim();
    const match = EmployeesService.WORK_LOCATIONS.find(
      (w) => w.toLowerCase() === clean.toLowerCase(),
    );
    if (!match) {
      throw new BadRequestException(
        `Work location must be one of: ${EmployeesService.WORK_LOCATIONS.join(', ')}`,
      );
    }
    const employee = await this.findOne(id);
    employee.workLocation = match;
    return employee.save();
  }

  async getMyWorkLocation(email: string): Promise<{
    employeeId: string;
    workLocation: string;
  }> {
    const employee = await this.findOneByEmail(email || '');
    if (!employee) {
      // owner / admin accounts that are not employees -> treated as On Job
      return { employeeId: '', workLocation: 'On Job' };
    }
    return {
      employeeId: employee.employeeId,
      workLocation: EmployeesService.normalizeWorkLocation(employee.workLocation),
    };
  }
}