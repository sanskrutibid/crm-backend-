import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Employee } from '../employees/schemas/employee.schema';
import { User } from '../users/schemas/user.schema';
import { Attendance } from '../attendance/schemas/attendance.schema';
import { Leave } from '../leaves/schemas/leave.schema';
import { Task } from '../tasks/schemas/task.schema';
import { Contact } from '../contacts/schemas/contact.schema';
import { Lead } from '../leads/schemas/lead.schema';
import { Holiday } from '../holidays/schemas/holiday.schema';
import { QueryKpiDto } from './dto/query-kpi.dto';

type Ymd = string; // YYYY-MM-DD

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const change = (cur: number, prev: number) =>
  prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null;

/** Local-date helpers (server date, no UTC shift). */
const ymd = (d: Date): Ymd =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: Ymd) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (s: Ymd, n: number): Ymd => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const eachDay = (a: Ymd, b: Ymd): Ymd[] => {
  const out: Ymd[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
};

interface EmpRow {
  id: string; // employee _id
  userId: string | null; // linked User _id (matched by email)
  name: string;
  department: string;
  active: boolean;
}

@Injectable()
export class KpiDashboardService {
  constructor(
    @InjectModel(Employee.name) private readonly employeeModel: Model<any>,
    @InjectModel(User.name) private readonly userModel: Model<any>,
    @InjectModel(Attendance.name) private readonly attendanceModel: Model<any>,
    @InjectModel(Leave.name) private readonly leaveModel: Model<any>,
    @InjectModel(Task.name) private readonly taskModel: Model<any>,
    @InjectModel(Contact.name) private readonly contactModel: Model<any>,
    @InjectModel(Lead.name) private readonly leadModel: Model<any>,
    @InjectModel(Holiday.name) private readonly holidayModel: Model<any>,
  ) {}

  // ───────────────────────── helpers ─────────────────────────

  /** All employees, each linked to its login User through email. */
  private async loadEmployees(): Promise<EmpRow[]> {
    const [emps, users] = await Promise.all([
      this.employeeModel.find().lean().exec(),
      this.userModel.find().select('email').lean().exec(),
    ]);
    const byEmail = new Map<string, string>(
      users.map((u: any) => [String(u.email).toLowerCase().trim(), String(u._id)]),
    );
    return emps.map((e: any) => {
      const mails = [e.officialEmail, e.personalEmail]
        .map((x) => String(x || '').toLowerCase().trim())
        .filter(Boolean);
      const uid = mails.map((m) => byEmail.get(m)).find(Boolean) ?? null;
      return {
        id: String(e._id),
        userId: uid,
        name: [e.firstName, e.lastName].filter(Boolean).join(' '),
        department: e.department || '—',
        active: String(e.status || 'Active').toLowerCase() === 'active',
      };
    });
  }

  private resolveRange(q: QueryKpiDto): { from: Ymd; to: Ymd } {
    const today = new Date();
    const t = ymd(today);
    switch (q.range) {
      case 'today':
        return { from: t, to: t };
      case 'week': {
        const d = new Date(today);
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
        return { from: ymd(d), to: t };
      }
      case 'year':
        return { from: `${today.getFullYear()}-01-01`, to: t };
      case 'custom': {
        const from = q.from || t;
        const to = q.to || t;
        return from <= to ? { from, to } : { from: to, to: from };
      }
      case 'month':
      default:
        return {
          from: ymd(new Date(today.getFullYear(), today.getMonth(), 1)),
          to: t,
        };
    }
  }

  private normAtt(s?: string): 'P' | 'L' | 'A' | null {
    const v = String(s || '').toLowerCase().replace(/[\s_-]/g, '');
    if (!v) return null;
    if (v === 'present' || v === 'halfday') return 'P';
    if (v === 'leave') return 'L';
    if (v === 'absent') return 'A';
    return null;
  }

  // ───────────────────────── metrics for one period ─────────────────────────

  private async metrics(from: Ymd, to: Ymd, emps: EmpRow[]) {
    const userIds = emps.map((e) => e.userId).filter(Boolean) as string[];
    const oids = userIds.map((id) => new Types.ObjectId(id));
    const start = parse(from);
    const endExcl = parse(addDays(to, 1));

    const [tasks, contacts, attendance, leaves, holidays, leads] = await Promise.all([
      // follow-ups = Tasks scheduled in range (scheduledDate is stored as YYYY-MM-DD)
      this.taskModel
        .find({ scheduledDate: { $gte: from, $lte: to }, assignedTo: { $in: oids } })
        .select('status assignedTo scheduledDate')
        .lean()
        .exec(),
      this.contactModel
        .find({
          customerType: 'Customer',
          createdAt: { $gte: start, $lt: endExcl },
          assignedTo: { $in: oids },
        })
        .select('assignedTo createdAt')
        .lean()
        .exec(),
      this.attendanceModel
        .find({ date: { $gte: from, $lte: to }, userId: { $in: oids } })
        .select('userId date punchInTime manualStatus')
        .lean()
        .exec(),
      this.leaveModel
        .find({
          status: 'Approved',
          startDate: { $lt: endExcl },
          endDate: { $gte: start },
        })
        .select('employeeEmail startDate endDate')
        .lean()
        .exec(),
      this.holidayModel
        .find({ date: { $gte: from, $lte: to }, status: { $ne: 'Inactive' } })
        .select('date')
        .lean()
        .exec(),
      this.leadModel
        .find({ assignDate: { $gte: start, $lt: endExcl }, assignedTo: { $in: oids } })
        .select('assignedTo status')
        .lean()
        .exec(),
    ]);

    const holidaySet = new Set(holidays.map((h: any) => h.date));
    const today = ymd(new Date());
    // working days = Mon–Sat, not holiday, not in the future
    const days = eachDay(from, to < today ? to : today).filter(
      (d) => parse(d).getDay() !== 0 && !holidaySet.has(d),
    );

    const attByUserDay = new Map<string, 'P' | 'L' | 'A'>();
    attendance.forEach((a: any) => {
      const s = this.normAtt(a.manualStatus) ?? (a.punchInTime ? 'P' : null);
      if (s) attByUserDay.set(`${a.userId}|${a.date}`, s);
    });

    const userToEmp = new Map<string, EmpRow>();
    emps.forEach((e) => e.userId && userToEmp.set(e.userId, e));

    const per = new Map<string, any>();
    emps.forEach((e) =>
      per.set(e.id, {
        customers: 0, fuDone: 0, fuPend: 0, P: 0, L: 0, A: 0, leads: 0, won: 0, lost: 0,
      }),
    );

    // attendance per employee/day (record → else approved leave → else absent)
    const leaveByEmail = new Map<string, { s: Ymd; e: Ymd }[]>();
    leaves.forEach((l: any) => {
      const k = String(l.employeeEmail || '').toLowerCase().trim();
      if (!k) return;
      (leaveByEmail.get(k) ?? leaveByEmail.set(k, []).get(k)!).push({
        s: ymd(new Date(l.startDate)),
        e: ymd(new Date(l.endDate)),
      });
    });
    const empMails = new Map<string, string[]>();
    const rawEmps = await this.employeeModel.find().select('officialEmail personalEmail').lean().exec();
    rawEmps.forEach((e: any) =>
      empMails.set(
        String(e._id),
        [e.officialEmail, e.personalEmail].map((x) => String(x || '').toLowerCase().trim()).filter(Boolean),
      ),
    );

    emps.forEach((e) => {
      const m = per.get(e.id);
      const myLeaves = (empMails.get(e.id) || []).flatMap((x) => leaveByEmail.get(x) || []);
      days.forEach((d) => {
        const rec = e.userId ? attByUserDay.get(`${e.userId}|${d}`) : undefined;
        if (rec) m[rec]++;
        else if (myLeaves.some((l) => d >= l.s && d <= l.e)) m.L++;
        else m.A++;
      });
    });

    tasks.forEach((t: any) =>
      (t.assignedTo || []).forEach((u: any) => {
        const e = userToEmp.get(String(u));
        if (!e) return;
        per.get(e.id)[t.status === 'Closed' ? 'fuDone' : 'fuPend']++;
      }),
    );
    contacts.forEach((c: any) => {
      const e = userToEmp.get(String(c.assignedTo));
      if (e) per.get(e.id).customers++;
    });
    leads.forEach((l: any) => {
      const e = userToEmp.get(String(l.assignedTo));
      if (!e) return;
      const m = per.get(e.id);
      m.leads++;
      if (l.status === 'Won') m.won++;
      if (l.status === 'Lost') m.lost++;
    });

    return { per, tasks, contacts, days, userToEmp };
  }

  private total(per: Map<string, any>) {
    const o = { customers: 0, fuDone: 0, fuPend: 0, P: 0, L: 0, A: 0 };
    per.forEach((m) => (Object.keys(o) as (keyof typeof o)[]).forEach((k) => (o[k] += m[k])));
    return {
      ...o,
      fu: o.fuDone + o.fuPend,
      productivity: pct(o.fuDone, o.fuDone + o.fuPend),
      attendance: pct(o.P, o.P + o.L + o.A),
    };
  }

  // ───────────────────────── public API ─────────────────────────

  async getFilters() {
    const emps = await this.loadEmployees();
    return {
      employees: emps.map((e) => ({ id: e.id, name: e.name, department: e.department, active: e.active })),
      departments: [...new Set(emps.map((e) => e.department))].sort(),
    };
  }

  async getDashboard(q: QueryKpiDto) {
    const all = await this.loadEmployees();
    const emps = all.filter(
      (e) =>
        (!q.employee || q.employee === 'all' || e.id === q.employee) &&
        (!q.department || q.department === 'all' || e.department === q.department),
    );

    const { from, to } = this.resolveRange(q);
    const len = eachDay(from, to).length;
    const prevTo = addDays(from, -1);
    const prevFrom = addDays(prevTo, -(len - 1));

    const [cur, prev] = await Promise.all([
      this.metrics(from, to, emps),
      this.metrics(prevFrom, prevTo, emps),
    ]);
    const c = this.total(cur.per);
    const p = this.total(prev.per);

    const kpi = (value: number, previous: number, suffix = '') => ({
      value, previous, suffix, change: change(value, previous),
    });

    const perEmployee = emps.map((e) => {
      const m = cur.per.get(e.id);
      return {
        id: e.id,
        name: e.name,
        department: e.department,
        status: e.active ? 'Active' : 'Inactive',
        customers: m.customers,
        followupsDone: m.fuDone,
        followupsPending: m.fuPend,
        productivity: pct(m.fuDone, m.fuDone + m.fuPend),
        attendance: pct(m.P, m.P + m.L + m.A),
        present: m.P,
        leave: m.L,
        absent: m.A,
        leadsAssigned: m.leads,
        leadsWon: m.won,
        leadsLost: m.lost,
      };
    });

    // time series: daily up to ~2 months, monthly after that
    const monthly = len > 62;
    const key = (d: string) => (monthly ? d.slice(0, 7) : d);
    const buckets = new Map<string, { customers: number; fuDone: number }>();
    const touch = (k: string) => buckets.get(k) ?? buckets.set(k, { customers: 0, fuDone: 0 }).get(k)!;
    eachDay(from, to).forEach((d) => touch(key(d)));
    cur.contacts.forEach((x: any) => (touch(key(ymd(new Date(x.createdAt)))).customers++));
    cur.tasks.forEach((t: any) => {
      if (t.status === 'Closed') touch(key(t.scheduledDate)).fuDone += (t.assignedTo || []).filter((u: any) => cur.userToEmp.has(String(u))).length;
    });
    const labels = [...buckets.keys()].sort();
    let run = 0;

    return {
      period: { from, to, prevFrom, prevTo },
      filters: { employee: q.employee ?? 'all', department: q.department ?? 'all' },
      kpis: {
        totalEmployees: emps.length,
        activeEmployees: emps.filter((e) => e.active).length,
        inactiveEmployees: emps.filter((e) => !e.active).length,
        newCustomers: kpi(c.customers, p.customers),
        totalFollowups: kpi(c.fu, p.fu),
        pendingFollowups: kpi(c.fuPend, p.fuPend),
        completedFollowups: kpi(c.fuDone, p.fuDone),
        productivity: kpi(c.productivity, p.productivity, '%'),
        attendance: kpi(c.attendance, p.attendance, '%'),
      },
      attendance: { present: c.P, leave: c.L, absent: c.A },
      series: {
        labels,
        newCustomers: labels.map((l) => buckets.get(l)!.customers),
        followupsDone: labels.map((l) => buckets.get(l)!.fuDone),
        cumulativeCustomers: labels.map((l) => (run += buckets.get(l)!.customers)),
      },
      perEmployee,
    };
  }
}
