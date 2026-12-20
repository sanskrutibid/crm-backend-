import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Lead, LeadDocument, LeadStatus } from './schemas/lead.schema';
import { Contact, ContactDocument } from '../contacts/schemas/contact.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import {
  Employee,
  EmployeeDocument,
} from '../employees/schemas/employee.schema';
import { Branch, BranchDocument } from '../branches/schemas/branch.schema';
import {
  LeadDashboardConfig,
  LeadDashboardConfigDocument,
} from './schemas/lead-dashboard-config.schema';
import {
  LeadImportLog,
  LeadImportLogDocument,
} from './schemas/lead-import-log.schema';
import { UsersService } from '../users/users.service';
import { ActivitiesService } from '../activities/activities.service';
import { ActivityType } from '../activities/schemas/activity.schema';
import { LeadsService } from './leads.service';
import { saveBase64ToFile } from '../../common/utils/base64-storage.util';
import { generateUniqueNumber } from '../../common/utils/Search.util';
import {
  BulkDeleteLeadsDto,
  ImportCommitDto,
  MutateLeadDto,
  TransferLeadsDto,
  UpdateLeadsConfigDto,
} from './dto/leads-dashboard.dto';

/* ------------------------------------------------------------------ */
/* Constants — HTML dashboard ke constants ke saath same rakhna        */
/* ------------------------------------------------------------------ */
export const DASH_STATUS = [
  'New',
  'Positive',
  'Negative',
  'Follow-up Required',
  'Not Connected',
  'Call Back Requested',
  'Interested',
  'Not Interested',
  'DND',
  'Site Visit Required',
  'Site Visit Scheduled',
  'Site Visit Completed',
  'Converted',
  'Invalid Number',
];
export const DASH_OUTCOME = [
  'Interested in Property',
  'Budget Issue',
  'Location Issue',
  'Price Negotiation',
  'Wants More Details',
  'Wants Site Visit',
  'Call Back Requested',
  'Not Reachable',
  'Not Interested',
  'Wrong Number',
  'Other',
];
const BAD_STAGES = ['Negative', 'Not Interested', 'DND', 'Invalid Number'];
const REMARK_TYPES = ['Call', 'Property', 'Negotiation', 'Customer feedback', 'General'];
const DOC_STATUS = ['Uploaded', 'Updated', 'Verified', 'Rejected'];
const DOC_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'xls', 'xlsx'];
const DEFAULT_FOLDERS = [
  'KYC Documents', 'Aadhaar Card', 'PAN Card', 'Property Documents',
  'Payment Proof', 'Agreement', 'Other Documents',
];
const MAX_DOC_CHARS = 14_000_000; // ~10 MB file (base64)
const PROFILE_KEYS = [
  'state', 'pref', 'req', 'seg', 'ptype', 'loc', 'prj', 'minB', 'maxB',
  'bhk', 'size', 'purpose', 'poss', 'loan', 'note',
];

export type DashRole = 'super' | 'admin' | 'emp';
export interface Person {
  key: string; // EMP001 (employeeId) ya user._id — dashboard me yehi "id" hai
  userId: string;
  name: string;
  email: string;
  role: DashRole;
  lb: string;
}
interface Ctx {
  me: Person;
  people: Person[];
  cfg: { empExport: boolean; customFields: string[] };
}

// Backend-side permission table (HTML ke PERMS jaisa). Server hi final authority hai.
const PERMS: Record<'admin' | 'emp', Record<string, boolean>> = {
  admin: {
    view: true, edit: true, share: true, import: true, export: true,
    upload: true, remark: true, status: true, followup: true, docdel: true, call: true,
  },
  emp: {
    view: true, edit: true, upload: true, remark: true,
    status: true, followup: true, call: true,
  },
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
const pad = (n: number) => String(n).padStart(2, '0');
const dayStr = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dayStr(new Date());
const clean = (v: any, max = 200) => String(v ?? '').trim().slice(0, max);
const digits10 = (v: any) => String(v ?? '').replace(/\D/g, '').slice(-10);
const EMAIL_RE = /^\S+@\S+\.\S+$/;

function parseBudget(v: any): number {
  const m = String(v ?? '').toLowerCase().match(/([\d.]+)\s*(cr|l|lakh|lac)?/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  if (isNaN(n)) return 0;
  return m[2] === 'cr' ? n * 1e7 : m[2] ? n * 1e5 : n;
}
function to12h(hhmm: string): string {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '12:00pm';
  let h = parseInt(m[1], 10);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m[2]}${ap}`;
}
function splitName(full: string) {
  const parts = clean(full, 120).split(/\s+/).filter(Boolean);
  const firstName = parts.shift() || 'Unknown';
  return { firstName, lastName: parts.join(' ') || undefined };
}
function legacyStatus(stage: string): LeadStatus {
  if (stage === 'Converted') return LeadStatus.WON;
  if (BAD_STAGES.includes(stage)) return LeadStatus.LOST;
  return LeadStatus.IN_PROGRESS;
}

@Injectable()
export class LeadsDashboardService {
  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(Contact.name) private readonly contactModel: Model<ContactDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Employee.name) private readonly employeeModel: Model<EmployeeDocument>,
    @InjectModel(Branch.name) private readonly branchModel: Model<BranchDocument>,
    @InjectModel(LeadDashboardConfig.name)
    private readonly cfgModel: Model<LeadDashboardConfigDocument>,
    @InjectModel(LeadImportLog.name)
    private readonly importLogModel: Model<LeadImportLogDocument>,
    private readonly usersService: UsersService,
    private readonly activities: ActivitiesService,
    private readonly leadsService: LeadsService,
  ) {}

  /* ================================================================ */
  /* Context: kaun hai, role kya hai, access hai ya nahi              */
  /* ================================================================ */
  private async loadPeople(): Promise<Person[]> {
    const [users, employees] = await Promise.all([
      this.userModel.find({ isActive: { $ne: false } }).lean().exec(),
      this.employeeModel.find().lean().exec(),
    ]);
    const empByEmail = new Map<string, any>();
    employees.forEach((e: any) =>
      [e.officialEmail, e.personalEmail]
        .filter(Boolean)
        .forEach((m: string) => empByEmail.set(String(m).toLowerCase().trim(), e)),
    );
    return users.map((u: any) => {
      const emp = empByEmail.get(String(u.email).toLowerCase());
      const owner = this.usersService.isOwnerEmail(u.email);
      const adminLike = /admin|manager|director|head/i.test(
        `${emp?.designation || ''} ${u.role || ''}`,
      );
      const role: DashRole = owner ? 'super' : adminLike ? 'admin' : 'emp';
      return {
        key: emp?.employeeId || String(u._id),
        userId: String(u._id),
        name: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
        email: u.email,
        role,
        lb: role === 'super' ? 'Super Admin' : role === 'admin' ? 'Admin' : 'Employee',
      };
    });
  }

  private async getCfg() {
    return this.cfgModel
      .findOneAndUpdate(
        { key: 'default' },
        { $setOnInsert: { key: 'default' } },
        { upsert: true, new: true },
      )
      .lean()
      .exec();
  }

  private async context(userId: string): Promise<Ctx> {
    const [people, cfg, userDoc] = await Promise.all([
      this.loadPeople(),
      this.getCfg(),
      this.userModel.findById(userId).exec(),
    ]);
    const me = people.find((p) => p.userId === String(userId));
    if (!me || !userDoc) throw new ForbiddenException('User not found');
    // Owner ya jise Permission screen se "data.leads" mila ho
    if (!this.usersService.getTabAccess(userDoc).includes('data.leads')) {
      throw new ForbiddenException('You do not have access to Leads');
    }
    return {
      me,
      people,
      cfg: { empExport: !!cfg?.empExport, customFields: cfg?.customFields || [] },
    };
  }

  private can(ctx: Ctx, action: string, lead?: any): boolean {
    const { me, cfg } = ctx;
    if (me.role === 'super') return true;
    if (me.role === 'emp' && lead) {
      const a = lead.assignedTo?._id ?? lead.assignedTo;
      if (!a || String(a) !== me.userId) return false; // row-level security
    }
    if (me.role === 'emp' && action === 'export') return cfg.empExport;
    return !!PERMS[me.role][action];
  }

  private need(ctx: Ctx, action: string, lead?: any) {
    if (!this.can(ctx, action, lead)) {
      throw new ForbiddenException('403 – you do not have permission for this action');
    }
  }

  private async bump(id?: string) {
    try {
      if (id) await this.cacheManager.del(`leads:id:${id}`);
      const v = (await this.cacheManager.get<number>('leads_version')) || 1;
      await this.cacheManager.set('leads_version', v + 1);
    } catch {
      /* cache optional */
    }
  }

  /* ================================================================ */
  /* Lead (DB) -> Dashboard shape (HTML jo expect karta hai)          */
  /* ================================================================ */
  private toDash(l: any, byUserId: Map<string, Person>) {
    const c = l.contactId && typeof l.contactId === 'object' ? l.contactId : null;
    const p = l.dashProfile || {};
    const assignedId = l.assignedTo?._id ?? l.assignedTo;
    const holder = assignedId ? byUserId.get(String(assignedId)) : undefined;
    const creator = l.createdBy && typeof l.createdBy === 'object' ? l.createdBy : null;
    const fu = l.dashFollowup || {};
    const code = l.leadCode || 'LD-' + String(l._id).slice(-6).toUpperCase();
    return {
      id: String(l._id),
      code,
      name: c ? `${c.firstName || ''} ${c.lastName || ''}`.trim() : '—',
      phone: c?.mobile || '',
      alt: c?.otherNumbers || '',
      email: c?.email || '',
      city: c?.city || '',
      state: p.state || '',
      pref: p.pref || 'Call',
      req: p.req || 'Buy',
      seg: p.seg || 'Residential',
      ptype: p.ptype || 'Apartment',
      loc: p.loc || '',
      prj: p.prj || '',
      minB: Number(p.minB) || 0,
      maxB: Number(p.maxB) || 0,
      bhk: p.bhk || 'NA',
      size: p.size || '',
      purpose: p.purpose || 'Self Use',
      poss: p.poss || 'Flexible',
      loan: p.loan || 'No',
      note: p.note || '',
      st: l.leadStage || 'New',
      out: l.dashOutcome || '',
      emp: holder ? holder.key : null,
      ad: assignedId ? dayStr(new Date(l.assignDate || l.createdAt)) : '',
      br: l.branch || '',
      cr: dayStr(new Date(l.createdAt || Date.now())),
      by: creator ? `${creator.firstName || ''} ${creator.lastName || ''}`.trim() : '—',
      upd: new Date(l.updatedAt || l.createdAt || Date.now()).toISOString(),
      fu: {
        req: !!fu.req,
        date: fu.date || '',
        time: fu.time || '',
        emp: fu.emp || '',
        rem: fu.rem || '',
      },
      fh: l.followupHistory || [],
      calls: l.callLogs || [],
      rk: l.remarks || [],
      docs: l.leadDocuments || [],
      fo: l.docFolders?.length ? l.docFolders : DEFAULT_FOLDERS,
      cu: l.customFields || {},
      hist: l.assignmentHistory || [],
      act: l.activityLog || [],
    };
  }

  private populate<T extends { populate: any }>(q: T): T {
    return q
      .populate('contactId')
      .populate('createdBy', 'firstName lastName') as T;
  }

  private mapPeople(people: Person[]) {
    return new Map(people.map((p) => [p.userId, p]));
  }

  /* ================================================================ */
  /* READ                                                             */
  /* ================================================================ */
  async meta(userId: string) {
    const ctx = await this.context(userId);
    const branches = await this.branchModel.find().select('name').lean().exec();
    const names = new Set<string>(branches.map((b: any) => b.name).filter(Boolean));
    if (!names.size) {
      (await this.leadModel.distinct('branch')).forEach((b) => b && names.add(b));
    }
    return {
      me: this.pub(ctx.me),
      users: ctx.people.map((p) => this.pub(p)),
      branches: [...names],
      cfg: { empExport: ctx.cfg.empExport, custom: ctx.cfg.customFields },
      statuses: DASH_STATUS,
      outcomes: DASH_OUTCOME,
    };
  }

  private pub(p: Person) {
    return { id: p.key, name: p.name, role: p.role, lb: p.lb };
  }

  async list(userId: string) {
    const ctx = await this.context(userId);
    this.need(ctx, 'view');
    const filter: any = { isDuplicateHidden: { $ne: true } };
    if (ctx.me.role === 'emp') filter.assignedTo = ctx.me.userId; // sirf apni leads
    const rows = await this.populate(this.leadModel.find(filter))
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean()
      .exec();
    const map = this.mapPeople(ctx.people);
    return rows.map((r: any) => this.toDash(r, map));
  }

  async importHistory(userId: string) {
    const ctx = await this.context(userId);
    this.need(ctx, 'import');
    const logs = await this.importLogModel.find().sort({ createdAt: -1 }).limit(100).lean().exec();
    return logs.map((h: any) => ({
      id: h.importId, file: h.file, by: h.by, ts: h.createdAt,
      total: h.total, ok: h.ok, bad: h.bad, dup: h.dup, un: h.unassigned,
    }));
  }

  /* ================================================================ */
  /* WRITE: ek lead par action                                        */
  /* ================================================================ */
  async mutate(userId: string, id: string, dto: MutateLeadDto) {
    const ctx = await this.context(userId);
    const action = clean(dto.action, 20);
    if (!['edit', 'status', 'followup', 'remark', 'upload', 'docdel', 'call'].includes(action)) {
      throw new BadRequestException('Unknown action');
    }
    const lead: any = await this.populate(this.leadModel.findById(id)).exec();
    if (!lead) throw new NotFoundException('Lead not found');
    this.need(ctx, action, lead);

    const patch = dto.patch || {};
    const nowIso = new Date().toISOString();
    let type = clean(dto.type, 80);
    let text = clean(dto.text, 500);

    switch (action) {
      case 'edit':
        await this.applyEdit(ctx, lead, patch);
        break;
      case 'status': {
        const st = clean(patch.st, 40);
        const out = clean(patch.out, 60);
        if (!DASH_STATUS.includes(st)) throw new BadRequestException('Invalid status');
        if (out && !DASH_OUTCOME.includes(out)) throw new BadRequestException('Invalid outcome');
        lead.leadStage = st;
        lead.dashOutcome = out;
        lead.status = legacyStatus(st); // purana In Progress/Won/Lost sync
        break;
      }
      case 'followup':
        this.applyFollowup(ctx, lead, patch.fu || {});
        break;
      case 'remark':
        this.applyRemark(ctx, lead, patch, nowIso);
        break;
      case 'upload':
        await this.applyUpload(ctx, lead, patch, nowIso);
        break;
      case 'docdel': {
        const before = lead.leadDocuments.length;
        lead.leadDocuments = lead.leadDocuments.filter((d: any) => d.id !== patch.id);
        if (lead.leadDocuments.length === before) throw new NotFoundException('Document not found');
        lead.markModified('leadDocuments');
        break;
      }
      case 'call':
        break; // sirf activity log (WhatsApp/dialer open)
    }

    lead.updatedBy = userId as any;
    lead.activityLog.unshift({
      type: type || 'Lead Updated',
      by: ctx.me.name,
      ts: nowIso,
      text,
    });
    lead.markModified('activityLog');
    await lead.save();
    await this.bump(id);
    return this.toDash(lead.toObject(), this.mapPeople(ctx.people));
  }

  private async applyEdit(ctx: Ctx, lead: any, patch: any) {
    const f = patch.fields || {};
    const contact: any = lead.contactId;

    if ('phone' in f) {
      const phone = digits10(f.phone);
      if (!/^\d{10}$/.test(phone)) throw new BadRequestException('Enter a valid 10-digit mobile number');
      if (contact && phone !== contact.mobile) {
        const clash = await this.contactModel
          .findOne({ mobile: phone, _id: { $ne: contact._id }, isDeleted: { $ne: true } })
          .lean()
          .exec();
        if (clash) throw new BadRequestException('This mobile number already belongs to another contact');
        contact.mobile = phone;
      }
    }
    if ('email' in f) {
      const email = clean(f.email, 120).toLowerCase();
      if (email && !EMAIL_RE.test(email)) throw new BadRequestException('Enter a valid email address');
      if (contact) contact.email = email || undefined;
    }
    if (contact) {
      if (f.name) {
        const n = splitName(f.name);
        contact.firstName = n.firstName;
        contact.lastName = n.lastName;
      }
      if ('alt' in f) contact.otherNumbers = clean(f.alt, 40);
      if ('city' in f) contact.city = clean(f.city, 80);
      await contact.save();
    }

    const profile = { ...(lead.dashProfile || {}) };
    for (const k of PROFILE_KEYS) {
      if (!(k in f)) continue;
      profile[k] = k === 'minB' || k === 'maxB' ? Math.max(0, Number(f[k]) || 0) : clean(f[k], 300);
    }
    lead.dashProfile = profile;
    lead.markModified('dashProfile');

    // purane pages ke liye short requirement text
    const rq = [profile.bhk && profile.bhk !== 'NA' ? profile.bhk + ' BHK' : '', profile.ptype, profile.loc ? 'in ' + profile.loc : '']
      .filter(Boolean).join(' ').trim();
    if (rq) lead.requirement = rq;

    if (patch.cu && typeof patch.cu === 'object') {
      const allowed = new Set(ctx.cfg.customFields);
      const cu: Record<string, string> = { ...(lead.customFields || {}) };
      Object.keys(patch.cu).forEach((k) => {
        if (allowed.has(k)) cu[k] = clean(patch.cu[k], 300);
      });
      lead.customFields = cu;
      lead.markModified('customFields');
    }

    // Document status sirf Admin / Super Admin badal sakte hain
    if (Array.isArray(patch.docStatus) && ctx.me.role !== 'emp') {
      patch.docStatus.forEach((x: any) => {
        const d = lead.leadDocuments.find((y: any) => y.id === x.id);
        if (d && DOC_STATUS.includes(x.s)) {
          d.s = x.s;
          d.u = new Date().toISOString();
          d.ub = ctx.me.name;
        }
      });
      lead.markModified('leadDocuments');
    }
  }

  private applyFollowup(ctx: Ctx, lead: any, fu: any) {
    const req = !!fu.req;
    const date = clean(fu.date, 10);
    if (req && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Pick a follow-up date');
    let emp = clean(fu.emp, 40);
    if (ctx.me.role === 'emp') emp = ctx.me.key; // employee sirf apne naam follow-up rakh sakta hai
    else if (emp && !ctx.people.some((p) => p.key === emp)) emp = '';
    const prev = lead.dashFollowup;
    if (prev && prev.date) lead.followupHistory.unshift({ ...prev });
    lead.dashFollowup = {
      req,
      date: req ? date : '',
      time: clean(fu.time, 5),
      emp,
      rem: clean(fu.rem, 300),
    };
    lead.markModified('dashFollowup');
    lead.markModified('followupHistory');
    if (req) {
      // purane Today's Follow-ups / Google Calendar logic ke liye
      lead.scheduleDate = date;
      lead.scheduleTime = to12h(lead.dashFollowup.time);
      if (lead.dashFollowup.rem) lead.followupNote = lead.dashFollowup.rem;
    }
  }

  private applyRemark(ctx: Ctx, lead: any, patch: any, nowIso: string) {
    const t = clean(patch.t, 2000);
    if (!t) throw new BadRequestException('Write a remark first');
    if (patch.op === 'edit') {
      const r = lead.remarks[Number(patch.index)];
      if (!r) throw new NotFoundException('Remark not found');
      if (ctx.me.role === 'emp' && r.by !== ctx.me.name) {
        throw new ForbiddenException('403 – you can edit only your own remarks');
      }
      r.t = t;
      r.ed = nowIso;
    } else {
      const ty = REMARK_TYPES.includes(patch.ty) ? patch.ty : 'General';
      const holder = ctx.people.find(
        (p) => p.userId === String(lead.assignedTo?._id ?? lead.assignedTo ?? ''),
      );
      lead.remarks.unshift({ t, ty, by: ctx.me.name, emp: holder?.name || ctx.me.name, ts: nowIso });
    }
    lead.markModified('remarks');
  }

  private async applyUpload(ctx: Ctx, lead: any, patch: any, nowIso: string) {
    const op = patch.op;
    if (op === 'folderAdd') {
      const name = clean(patch.name, 60);
      if (!name) throw new BadRequestException('Folder name required');
      if (!lead.docFolders.includes(name)) lead.docFolders.push(name);
      lead.markModified('docFolders');
      return;
    }
    if (op === 'folderRename') {
      const from = clean(patch.from, 60);
      const to = clean(patch.to, 60);
      const i = lead.docFolders.indexOf(from);
      if (i < 0 || !to) throw new BadRequestException('Invalid folder');
      lead.docFolders[i] = to;
      lead.leadDocuments.forEach((d: any) => {
        if (d.fo === from) d.fo = to;
      });
      lead.markModified('docFolders');
      lead.markModified('leadDocuments');
      return;
    }
    if (op !== 'add' && op !== 'replace') throw new BadRequestException('Invalid upload operation');

    const n = clean(patch.n, 150);
    const ext = n.split('.').pop()?.toLowerCase() || '';
    if (!DOC_EXT.includes(ext)) throw new BadRequestException('Unsupported file type');
    const dataUrl = String(patch.dataUrl || '');
    if (!dataUrl.startsWith('data:')) throw new BadRequestException('File content missing');
    if (dataUrl.length > MAX_DOC_CHARS) throw new BadRequestException('File too large (max 10 MB)');
    const url = await saveBase64ToFile(dataUrl, 'lead-documents');

    if (op === 'add') {
      const fo = clean(patch.fo, 60);
      if (!lead.docFolders.includes(fo)) throw new BadRequestException('Choose a valid folder');
      lead.leadDocuments.unshift({
        id: 'd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        n, fo, by: ctx.me.name, d: nowIso, u: nowIso, ub: ctx.me.name, s: 'Uploaded', url,
      });
    } else {
      const d = lead.leadDocuments.find((x: any) => x.id === patch.id);
      if (!d) throw new NotFoundException('Document not found');
      Object.assign(d, { n, url, u: nowIso, ub: ctx.me.name, s: 'Updated' });
    }
    lead.markModified('leadDocuments');
  }

  /* ================================================================ */
  /* Transfer / Delete / Import / Config                              */
  /* ================================================================ */
  async transfer(userId: string, dto: TransferLeadsDto) {
    const ctx = await this.context(userId);
    this.need(ctx, 'share'); // sirf Admin / Super Admin
    const target = ctx.people.find((p) => p.key === dto.to && p.role === 'emp');
    if (!target) throw new BadRequestException('Choose a valid employee');
    const leads: any[] = await this.leadModel.find({ _id: { $in: dto.ids } }).exec();
    const byUser = this.mapPeople(ctx.people);
    const nowIso = new Date().toISOString();
    for (const l of leads) {
      const prev = l.assignedTo ? byUser.get(String(l.assignedTo)) : undefined;
      l.assignedTo = target.userId as any;
      l.assignDate = new Date();
      l.assignmentHistory.push({ d: todayStr(), f: prev?.name || '—', t: target.name, by: ctx.me.name });
      l.activityLog.unshift({
        type: prev ? 'Lead Transferred' : 'Lead Assigned',
        by: ctx.me.name, ts: nowIso, text: 'To ' + target.name,
      });
      l.markModified('assignmentHistory');
      l.markModified('activityLog');
      l.updatedBy = userId as any;
      await l.save();
    }
    await this.activities.log(
      `Transferred ${leads.length} lead(s) to ${target.name} (dashboard)`,
      ActivityType.LEAD, userId,
    );
    await this.bump();
    return { count: leads.length, to: target.name };
  }

  async bulkDelete(userId: string, dto: BulkDeleteLeadsDto) {
    const ctx = await this.context(userId);
    if (ctx.me.role !== 'super') throw new ForbiddenException('403 – super admin only');
    let count = 0;
    for (const id of dto.ids) {
      try {
        await this.leadsService.remove(id); // calendar event + cache + activity wahi purana logic
        count++;
      } catch {
        /* already deleted */
      }
    }
    return { count };
  }

  async updateConfig(userId: string, dto: UpdateLeadsConfigDto) {
    const ctx = await this.context(userId);
    if (ctx.me.role !== 'super') throw new ForbiddenException('403 – super admin only');
    const $set: any = {};
    if (typeof dto.empExport === 'boolean') $set.empExport = dto.empExport;
    if (Array.isArray(dto.customFields)) {
      $set.customFields = [...new Set(dto.customFields.map((x) => clean(x, 60)).filter(Boolean))];
    }
    const cfg = await this.cfgModel
      .findOneAndUpdate({ key: 'default' }, { $set }, { upsert: true, new: true })
      .lean()
      .exec();
    return { empExport: !!cfg?.empExport, custom: cfg?.customFields || [] };
  }

  async importCommit(userId: string, dto: ImportCommitDto) {
    const ctx = await this.context(userId);
    this.need(ctx, 'import');
    const items = (dto.items || []).slice(0, 2000);
    const empKeys = new Map(ctx.people.filter((p) => p.role === 'emp').map((p) => [p.key, p]));
    const rejected: { n: number; name: string; phone: string; err: string }[] = [];
    const seen = new Set<string>();
    const good: any[] = [];

    // 1) validate (server pe dobara, client pe bharosa nahi)
    items.forEach((raw, i) => {
      const o = {
        n: i + 2,
        name: clean(raw.name, 120),
        phone: digits10(raw.phone),
        email: clean(raw.email, 120).toLowerCase(),
        req: clean(raw.req, 20),
        ptype: clean(raw.ptype, 40),
        loc: clean(raw.loc, 120),
        budget: raw.budget,
        bhk: clean(raw.bhk, 20),
        br: clean(raw.br, 80),
        src: clean(raw.src, 80),
        rem: clean(raw.rem, 500),
        emp: clean(raw.emp, 40),
      };
      const err: string[] = [];
      if (!o.name) err.push('Missing name');
      if (!/^[6-9]\d{9}$/.test(o.phone)) err.push('Invalid phone');
      if (o.email && !EMAIL_RE.test(o.email)) err.push('Invalid email');
      if (err.length) return rejected.push({ n: o.n, name: o.name, phone: o.phone, err: err.join(', ') });
      if (seen.has(o.phone)) return rejected.push({ n: o.n, name: o.name, phone: o.phone, err: 'Duplicate phone' });
      seen.add(o.phone);
      good.push(o);
    });

    // 2) duplicate: jis contact ki lead pehle se hai wo skip
    const contacts: any[] = await this.contactModel
      .find({ mobile: { $in: good.map((g) => g.phone) }, isDeleted: { $ne: true } })
      .exec();
    const contactByPhone = new Map(contacts.map((c) => [c.mobile, c]));
    const withLead = new Set(
      (await this.leadModel.distinct('contactId', { contactId: { $in: contacts.map((c) => c._id) } })).map(String),
    );
    const toCreate = good.filter((g) => {
      const c = contactByPhone.get(g.phone);
      if (c && withLead.has(String(c._id))) {
        rejected.push({ n: g.n, name: g.name, phone: g.phone, err: 'Duplicate phone' });
        return false;
      }
      return true;
    });

    // 3) lead codes ek saath reserve
    await this.getCfg();
    const seq: any = await this.cfgModel
      .findOneAndUpdate({ key: 'default' }, { $inc: { leadSeq: toCreate.length } }, { new: true })
      .lean()
      .exec();
    let code = (seq?.leadSeq || 10000) - toCreate.length;

    const nowIso = new Date().toISOString();
    const branches = await this.branchModel.find().select('name').lean().exec();
    const defaultBranch = (branches[0] as any)?.name || 'Global Team';
    const created: any[] = [];
    let assigned = 0;

    for (const g of toCreate) {
      let contact = contactByPhone.get(g.phone);
      if (!contact) {
        const nm = splitName(g.name);
        contact = await this.contactModel.create({
          firstName: nm.firstName,
          lastName: nm.lastName,
          customerType: 'Customer',
          contactType: 'Employee',
          countryCode: '+91',
          mobile: g.phone,
          email: g.email || undefined,
          uniqueNumber: generateUniqueNumber(),
          source: g.src || 'Spreadsheet Import',
          branch: g.br || defaultBranch,
        } as any);
      }
      const holder = g.emp ? empKeys.get(g.emp) : undefined;
      if (holder) assigned++;
      const bud = parseBudget(g.budget);
      const reqText =
        [g.bhk && g.bhk !== 'NA' ? g.bhk : '', g.ptype, g.loc ? 'in ' + g.loc : ''].filter(Boolean).join(' ').trim() ||
        'Imported lead';
      code += 1;
      const lead: any = await this.leadModel.create({
        contactId: contact._id,
        requirement: reqText,
        followupNote: g.rem || 'Imported lead',
        scheduleDate: todayStr(),
        scheduleTime: '12:00pm',
        source: g.src || 'Spreadsheet Import',
        branch: g.br || defaultBranch,
        assignedTo: holder?.userId,
        assignDate: new Date(),
        createdBy: userId,
        updatedBy: userId,
        leadCode: 'LD-' + code,
        leadStage: 'New',
        dashProfile: {
          req: ['Buy', 'Rent', 'Invest'].includes(g.req) ? g.req : 'Buy',
          seg: 'Residential',
          ptype: g.ptype || 'Apartment',
          loc: g.loc,
          minB: bud,
          maxB: bud,
          bhk: (String(g.bhk).match(/\d/) || ['NA'])[0],
          purpose: 'Self Use',
          poss: 'Flexible',
          loan: 'No',
          note: g.rem,
        },
        assignmentHistory: holder
          ? [{ d: todayStr(), f: '—', t: holder.name, by: ctx.me.name }]
          : [],
        remarks: g.rem
          ? [{ t: g.rem, ty: 'General', by: ctx.me.name, emp: holder?.name || '—', ts: nowIso }]
          : [],
        activityLog: [
          { type: 'Lead Created', by: ctx.me.name, ts: nowIso, text: 'Source: ' + (g.src || 'Spreadsheet Import') },
          ...(holder ? [{ type: 'Lead Assigned', by: ctx.me.name, ts: nowIso, text: 'Assigned to ' + holder.name }] : []),
        ].reverse(),
      } as any);
      created.push(lead);
    }

    const count = await this.importLogModel.countDocuments();
    const log = await this.importLogModel.create({
      importId: 'IMP-' + String(count + 1).padStart(3, '0'),
      file: clean(dto.file, 150),
      by: ctx.me.name,
      total: Number(dto.total) || items.length,
      ok: created.length,
      bad: rejected.filter((r) => r.err !== 'Duplicate phone').length,
      dup: rejected.filter((r) => r.err === 'Duplicate phone').length,
      unassigned: created.length - assigned,
    });
    await this.activities.log(
      `Imported ${created.length} leads via Leads Dashboard (${log.importId})`,
      ActivityType.LEAD, userId,
    );
    await this.bump();

    const fresh = await this.populate(this.leadModel.find({ _id: { $in: created.map((c) => c._id) } }))
      .lean()
      .exec();
    const map = this.mapPeople(ctx.people);
    return {
      imported: created.length,
      rejected,
      history: {
        id: log.importId, file: log.file, by: log.by, ts: (log as any).createdAt,
        total: log.total, ok: log.ok, bad: log.bad, dup: log.dup, un: log.unassigned,
      },
      leads: fresh.map((r: any) => this.toDash(r, map)),
    };
  }
}
