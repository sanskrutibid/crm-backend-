import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { UserDocument } from '../users/schemas/user.schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { LogoutDto } from './dto/logout.dto';
import { LoginHistoryService } from '../login-history/login-history.service';
import { EmployeesService } from '../employees/employees.service';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private configService: ConfigService,
    private loginHistoryService: LoginHistoryService,
    private employeesService: EmployeesService,
  ) {}

  async checkEmployee(email: string, name: string) {
    if (!email || !name) {
      throw new BadRequestException('Email and Name are required');
    }

    const employee = await this.employeesService.findOneByEmail(
      email.toLowerCase().trim(),
    );

    if (!employee) {
      return {
        exists: false,
        message: 'No employee found with this email',
      };
    }

    const enteredName = name.trim().toLowerCase();
    const employeeName = `${employee.firstName} ${employee.lastName}`
      .trim()
      .toLowerCase();

    if (enteredName !== employeeName) {
      return {
        exists: false,
        message: 'Name does not match the employee record',
      };
    }

    return {
      exists: true,
      message: 'Employee verified',
    };
  }

  async register(_registerDto: RegisterDto): Promise<any> {
    throw new ForbiddenException(
      'Sign up is disabled. Please contact the owner for your login details.',
    );
  }

  async login(
    loginDto: LoginDto,
    clientInfo: { ip: string; userAgent: string },
  ) {
    const cleanEmail = loginDto.email.toLowerCase().trim();

    const owners = (
      this.configService.get<string>('OWNER_EMAILS') || ''
    )
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);

    const isOwner = owners.includes(cleanEmail);

    let isPasswordValid = false;
    let user: UserDocument | null = null;
    // [NEW] the employee record of the person who is logging in (null for the owner)
    let loggedInEmployee: any = null;

    // OWNER LOGIN
    if (isOwner) {
      user = await this.usersService.findByEmail(cleanEmail);

      if (user?.password) {
        isPasswordValid = await bcrypt.compare(
          loginDto.password,
          user.password,
        );
      }
    } else {
      // EMPLOYEE LOGIN
      const employee =
        await this.employeesService.findOneByEmail(cleanEmail);

      if (!employee) {
        throw new UnauthorizedException(
          'You do not have CRM access.',
        );
      }

      if (employee.status !== 'Active') {
        throw new UnauthorizedException(
          'Your account is inactive. Please contact the administrator.',
        );
      }

      if (
        employee.officialEmail &&
        employee.officialEmail.toLowerCase().trim() !== cleanEmail
      ) {
        throw new UnauthorizedException(
          `Please log in using your official email: ${employee.officialEmail}`,
        );
      }

      isPasswordValid =
        !!employee.password &&
        employee.password === loginDto.password;

      loggedInEmployee = employee;

      if (isPasswordValid) {
        user = await this.usersService.findByEmail(cleanEmail);

        // Create user account on first employee login
        if (!user) {
          user = await this.usersService.create({
            email: cleanEmail,
            firstName: employee.firstName || 'Unknown',
            lastName: employee.lastName || '',
            role: 'Agent/Broker',
            password: loginDto.password,
          });
        }
      }
    }

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user) {
      throw new UnauthorizedException('User account not found');
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Your account is inactive. Please contact the administrator.',
      );
    }

    const token = this.generateToken(user);

    await this.loginHistoryService.create({
      userId: user._id.toString(),
      type: 'login',
      ip: clientInfo.ip,
      userAgent: clientInfo.userAgent,
      lat: loginDto.lat,
      long: loginDto.long,
    });

    // [NEW] For an employee the NAME always comes from his own employee record,
    // and the email is always the one he typed to log in (his own id).
    const displayFirstName = loggedInEmployee?.firstName || user.firstName;
    const displayLastName =
      loggedInEmployee ? (loggedInEmployee.lastName || '') : user.lastName;

    return {
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: displayFirstName,
        lastName: displayLastName,
        role: user.role,
        isOwner: this.usersService.isOwnerEmail(user.email),
        tabAccess: await this.usersService.getTabAccessWithAncestors(user),
      },
      accessToken: token,
    };
  }

  async logout(
    userId: string,
    logoutDto: LogoutDto,
    clientInfo: { ip: string; userAgent: string },
  ) {
    await this.loginHistoryService.create({
      userId,
      type: 'logout',
      ip: clientInfo.ip,
      userAgent: clientInfo.userAgent,
      lat: logoutDto.lat,
      long: logoutDto.long,
    });

    return {
      success: true,
    };
  }

  private generateToken(user: any): string {
    const secret = this.configService.get<string>('JWT_SECRET');

    if (!secret) {
      throw new Error('JWT_SECRET is not set');
    }

    const payload = {
      sub: user.id ?? user._id.toString(),
      email: user.email,
      role: user.role,
    };

    return jwt.sign(payload, secret, {
      expiresIn: '1d',
    });
  }
}