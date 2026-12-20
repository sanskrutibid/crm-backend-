import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import * as bcrypt from 'bcryptjs';

/**
 * Server start hote hi owner login ko theek kar deta hai:
 *  1. email ko OWNER_EMAILS me jodta hai (runtime par)
 *  2. `users` me owner user banata hai / password sahi karta hai (bcrypt hash)
 *  3. agar `employees` me isi email ka record hai to usme bhi password (plain, jaisa login code
 *     check karta hai) aur status 'Active' set karta hai, kyunki tab login wahin se hota hai.
 *
 * Har start par password isi file wale password se match karwa deta hai.
 * Login hone ke baad chaho to AuthModule se OwnerSeedService hata do (aur password badal lo).
 */
const OWNER_EMAIL = 'yash@vaultstone.in';
const OWNER_PASSWORD = 'Yashwini@0712';
const OWNER_FIRST_NAME = 'Yash';

@Injectable()
export class OwnerSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(OwnerSeedService.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onApplicationBootstrap() {
    try {
      // 1) OWNER_EMAILS me email jodo
      const owners = (process.env.OWNER_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
      if (!owners.includes(OWNER_EMAIL)) {
        process.env.OWNER_EMAILS = [...owners, OWNER_EMAIL].join(',');
      }

      // 2) users collection
      const users = this.connection.collection('users');
      const existing: any = await users.findOne({ email: OWNER_EMAIL });

      if (!existing) {
        await users.insertOne({
          email: OWNER_EMAIL,
          password: await bcrypt.hash(OWNER_PASSWORD, 10),
          firstName: OWNER_FIRST_NAME,
          lastName: '',
          role: 'Admin',
          isActive: true,
          isRegistered: true,
          customPermissions: {},
          googleCalendarConnected: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        this.logger.log(`[users] owner created: ${OWNER_EMAIL}`);
      } else {
        const set: any = { isActive: true, isRegistered: true, updatedAt: new Date() };
        const passwordOk =
          !!existing.password && (await bcrypt.compare(OWNER_PASSWORD, existing.password));
        if (!passwordOk) set.password = await bcrypt.hash(OWNER_PASSWORD, 10);
        await users.updateOne({ _id: existing._id }, { $set: set });
        this.logger.log(
          `[users] owner ensured: ${OWNER_EMAIL}${passwordOk ? ' (password already correct)' : ' (password reset)'}`,
        );
      }

      // 3) employees collection (agar isi email ka record ho)
      const employees = this.connection.collection('employees');
      const emp: any = await employees.findOne({
        $or: [{ officialEmail: OWNER_EMAIL }, { email: OWNER_EMAIL }],
      });
      if (emp) {
        await employees.updateOne(
          { _id: emp._id },
          { $set: { password: OWNER_PASSWORD, status: 'Active', officialEmail: OWNER_EMAIL } },
        );
        this.logger.log(`[employees] record found for ${OWNER_EMAIL}: password + status Active set`);
      } else {
        this.logger.log(`[employees] no record for ${OWNER_EMAIL} (owner login uses users collection)`);
      }
    } catch (err: any) {
      this.logger.error(`Owner seed failed: ${err?.message || err}`);
    }
  }
}