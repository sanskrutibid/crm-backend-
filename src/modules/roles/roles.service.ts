import { BadRequestException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Role, RoleDocument } from './schemas/role.schema';
import { ALL_ACCESS_IDS, cleanAccess } from './access-tree';

const PERMISSION_SCHEMA = [
  {
    id: 'audit',
    permissions: ['view', 'add', 'edit', 'delete'],
  },
  {
    id: 'account',
    permissions: ['view', 'add', 'edit', 'delete', 'transfer', 'history'],
  },
  {
    id: 'lead',
    permissions: [
      'view',
      'add',
      'edit',
      'delete',
      'transfer',
      'history',
      'followup',
      'status',
      'reassign',
      'duplicate',
    ],
  },
  {
    id: 'opportunity',
    permissions: [
      'view',
      'add',
      'edit',
      'delete',
      'transfer',
      'history',
      'followup',
      'status',
      'reassign',
    ],
  },
  {
    id: 'property',
    permissions: [
      'view',
      'add',
      'edit',
      'delete',
      'transfer',
      'history',
      'followup',
      'status',
      'reassign',
    ],
  },
  {
    id: 'project',
    permissions: ['view', 'add', 'edit', 'delete', 'transfer'],
  },
  {
    id: 'document',
    permissions: ['view', 'add', 'edit', 'delete'],
  },
  {
    id: 'agreement',
    permissions: ['view', 'add', 'edit', 'delete'],
  },
  {
    id: 'import',
    permissions: ['reports'],
  },
  {
    id: 'siteVisits',
    permissions: ['view', 'add', 'delete'],
  },
  {
    id: 'marketing',
    permissions: ['marketing_campaign'],
  },
  {
    id: 'user',
    permissions: ['view'],
  },
  {
    id: 'other',
    permissions: [
      'activity',
      'dataDisposal',
      'agentCommission',
      'dashboard',
      'websitePublish',
      'groupTransfer',
      'scheduleInteraction',
      'communication',
      'limitContacts',
      'courierBooking',
      'tasking',
      'requiredLocation',
      'dndBypass',
      'attendanceSelfie',
    ],
  },
  {
    id: 'controlPanel',
    permissions: ['setup', 'apiConfiguration', 'dataSecurityAudit'],
  },
];

const createInitialPermissions = (roleType: string): Record<string, boolean> => {
  const perms: Record<string, boolean> = {};
  PERMISSION_SCHEMA.forEach((group) => {
    group.permissions.forEach((p) => {
      const key = `${group.id}_${p}`;
      if (roleType === 'admin') {
        perms[key] = true;
      } else if (roleType === 'broker') {
        const readWrite = [
          'view',
          'add',
          'edit',
          'transfer',
          'history',
          'followup',
          'status',
          'reassign',
          'duplicate',
          'reports',
          'marketing_campaign',
          'activity',
          'dashboard',
          'communication',
          'tasking',
        ];
        perms[key] = readWrite.includes(p) && group.id !== 'controlPanel';
      } else if (roleType === 'editor') {
        const readWrite = [
          'view',
          'add',
          'edit',
          'history',
          'activity',
          'dashboard',
        ];
        perms[key] = readWrite.includes(p) && group.id !== 'controlPanel';
      } else if (roleType === 'buyer') {
        perms[key] = ['view', 'dashboard'].includes(p);
      } else {
        perms[key] = false;
      }
    });
  });
  return perms;
};

@Injectable()
export class RolesService implements OnModuleInit {
  constructor(
    @InjectModel(Role.name) private readonly roleModel: Model<RoleDocument>,
  ) {}

  // [NEW] role -> access ka in-memory cache (sync getTabAccess ke liye)
  private accessCache = new Map<string, string[]>();

  async refreshAccessCache(): Promise<void> {
    const roles = await this.roleModel.find().select('name accessPerms').lean().exec();
    this.accessCache = new Map(roles.map((r: any) => [r.name, cleanAccess(r.accessPerms)]));
  }

  getCachedAccess(name: string): string[] {
    return this.accessCache.get(name) ?? [];
  }

  async onModuleInit() {
    await this.initRoles();
    await this.refreshAccessCache();
    // doosre server instance ke badlav 30 sec mein pakad lo
    setInterval(() => this.refreshAccessCache().catch(() => undefined), 30000).unref();
  }

  private async initRoles() {
    // [NEW] Purane database mein Super Admin ko accessPerms de do (ek baar)
    await this.roleModel
      .updateOne(
        { name: 'Super Admin', $or: [{ accessPerms: { $exists: false } }, { accessPerms: { $size: 0 } }] },
        { $set: { accessPerms: ALL_ACCESS_IDS } },
      )
      .exec();

    const count = await this.roleModel.countDocuments().exec();
    if (count === 0) {
      const initialRoles = [
        {
          name: 'Super Admin',
          permissions: createInitialPermissions('admin'),
          accessPerms: ALL_ACCESS_IDS,
          isSystem: true,
        },
        {
          name: 'Agent/Broker',
          permissions: createInitialPermissions('broker'),
          isSystem: true,
        },
        {
          name: 'Editor',
          permissions: createInitialPermissions('editor'),
          isSystem: true,
        },
        {
          name: 'Client/Buyer',
          permissions: createInitialPermissions('buyer'),
          isSystem: true,
        },
      ];
      await this.roleModel.insertMany(initialRoles);
      console.log('🌱 seeded default roles database collection successfully.');
    }
  }

  // ================= ADMIN ACCESS (owner only, controller par OwnerGuard) =================

  /** Role ke access ids (cleaned). Role na mile to []. */
  async getAccessByName(name: string): Promise<string[]> {
    const role = await this.findByName(name);
    return role ? cleanAccess(role.accessPerms) : [];
  }

  /** Access Management screen: saare roles + unke access */
  async listWithAccess() {
    const roles = await this.roleModel.find().sort({ createdAt: 1 }).exec();
    return roles.map((r) => ({
      id: r._id.toString(),
      name: r.name,
      description: r.description || '',
      isSystem: !!r.isSystem,
      perms: cleanAccess(r.accessPerms),
    }));
  }

  /** Role banao / uska access save karo (owner) */
  async saveAccess(name: string, perms: string[], description?: string) {
    const clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) throw new BadRequestException('Role name is required');
    const access = cleanAccess(perms);

    let role = await this.findByName(clean);
    if (!role) {
      role = new this.roleModel({ name: clean, permissions: new Map(), isSystem: false });
    }
    role.accessPerms = access;
    if (description !== undefined) role.description = description;
    await role.save();
    await this.refreshAccessCache();
    return { name: role.name, perms: access };
  }

  async renameRole(oldName: string, newName: string) {
    const role = await this.findByName(oldName);
    if (!role) throw new NotFoundException('Role not found');
    if (role.isSystem) throw new BadRequestException('System role rename nahi ho sakta');
    const clean = String(newName || '').trim().replace(/\s+/g, ' ');
    if (!clean) throw new BadRequestException('Role name is required');
    if (clean !== oldName && (await this.findByName(clean))) {
      throw new BadRequestException('Is naam ka role pehle se hai');
    }
    role.name = clean;
    await role.save();
    await this.refreshAccessCache();
    return { name: role.name };
  }

  async findAll(): Promise<RoleDocument[]> {
    return this.roleModel.find().exec();
  }

  async findByName(name: string): Promise<RoleDocument | null> {
    return this.roleModel.findOne({ name }).exec();
  }

  async createOrUpdate(roleData: {
    name: string;
    permissions: Record<string, boolean>;
    isSystem?: boolean;
  }): Promise<RoleDocument> {
    const existing = await this.findByName(roleData.name);
    if (existing) {
      existing.permissions = new Map(Object.entries(roleData.permissions));
      const saved = await existing.save();
      await this.refreshAccessCache();
      return saved;
    }
    const newRole = new this.roleModel({
      name: roleData.name,
      permissions: new Map(Object.entries(roleData.permissions)),
      isSystem: roleData.isSystem ?? false,
    });
    return newRole.save();
  }

  async delete(name: string): Promise<void> {
    const existing = await this.findByName(name);
    if (existing && !existing.isSystem) {
      await this.roleModel.deleteOne({ name }).exec();
      await this.refreshAccessCache();
    }
  }
}
