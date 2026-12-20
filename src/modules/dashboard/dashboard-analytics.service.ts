import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Lead, LeadDocument } from '../leads/schemas/lead.schema';
import { Opportunity, OpportunityDocument } from '../opportunities/schemas/opportunity.schema';
import { Property, PropertyDocument } from '../properties/schemas/property.schema';
import { Project, ProjectDocument } from '../projects/schemas/project.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Activity, ActivityDocument } from '../activities/schemas/activity.schema';
import { Employee, EmployeeDocument } from '../employees/schemas/employee.schema';
import { Holiday, HolidayDocument } from '../holidays/schemas/holiday.schema';
import { DashboardFilterDto } from './dto/dashboard-filter.dto';
import {
  LEAD_STATUSES,
  OPP_STAGES,
  PIPE,
  classifyLeadStatus,
  classifyOppStage,
  dayOf,
  dayToIso,
  endOfMonth,
  escapeRegex,
  firstOfMonth,
  inR,
  monthKey,
  monthLabel,
  monthStart,
  nextAnniversary,
  normTime,
  parseMoney,
  parseScheduleDate,
  pct,
  pipeIndex,
  prevRange,
  resolveRange,
  toRupees,
  weekStart,
} from './dashboard.util';

/**
 * Roles that only see their OWN assigned data. Everybody else (Admin,
 * Super Admin, Agent/Broker ...) sees the whole company, exactly like the
 * old dashboard did. Add role names (lower-case) here to restrict them.
 */
const OWN_DATA_ROLES = ['employee', 'sales executive', 'telecaller'];

export interface AuthUser {
  id: string;
  role?: string;
  email?: string;
}

type L = {
  id: string;
  name: string;
  source: string;
  status: string;
  emp: string | null;
  created: number;
  contactId: string | null;
  value: number;
  hasVisit: boolean;
  visitDone: boolean;
  schedDate: number | null;
  schedTime: string;
  closed: boolean;
  note: string;
  next: string;
  text: string;
};

type O = {
  id: string;
  lead: string;
  emp: string | null;
  stage: string;
  status: string;
  value: number;
  created: number;
  contactId: string | null;
  text: string;
};

@Injectable()
export class SuperAdminDashboardService {
  constructor(
    @InjectModel(Lead.name) private readonly leadModel: Model<LeadDocument>,
    @InjectModel(Opportunity.name) private readonly oppModel: Model<OpportunityDocument>,
    @InjectModel(Property.name) private readonly propertyModel: Model<PropertyDocument>,
    @InjectModel(Project.name) private readonly projectModel: Model<ProjectDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Activity.name) private readonly activityModel: Model<ActivityDocument>,
    @InjectModel(Employee.name) private readonly employeeModel: Model<EmployeeDocument>,
    @InjectModel(Holiday.name) private readonly holidayModel: Model<HolidayDocument>,
  ) {}

  private isOwnScope(role?: string) {
    return OWN_DATA_ROLES.includes(String(role || '').trim().toLowerCase());
  }

  private fullName(u: any) {
    return `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.email || 'Unknown';
  }

  /* ================================================================ */
  /* Options for the "Edit Dashboard" form                             */
  /* ================================================================ */
  async getFilterOptions(user: AuthUser) {
    const own = this.isOwnScope(user.role);
    const [users, sources, projects, ptA, ptB] = await Promise.all([
      this.userModel.find({ isActive: true }).select('firstName lastName email').lean().exec(),
      this.leadModel.distinct('source').exec(),
      this.projectModel.find().select('projectName').sort({ projectName: 1 }).lean().exec(),
      this.propertyModel.distinct('propertyType').exec(),
      this.propertyModel.distinct('type').exec(),
    ]);
    const clean = (a: any[]) =>
      [...new Set(a.map((x) => String(x || '').trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y));

    return {
      presets: [
        { value: 'today', label: "Today's leads" },
        { value: 'yesterday', label: "Yesterday's leads" },
        { value: 'week', label: 'This week' },
        { value: 'lastweek', label: 'Last week' },
        { value: 'month', label: 'This month' },
        { value: 'lastmonth', label: 'Last month' },
        { value: 'quarter', label: 'This quarter' },
        { value: 'year', label: 'This year' },
        { value: 'custom', label: 'Custom range' },
      ],
      employees: own
        ? users.filter((u: any) => String(u._id) === String(user.id)).map((u: any) => ({ id: String(u._id), name: this.fullName(u) }))
        : users.map((u: any) => ({ id: String(u._id), name: this.fullName(u) })).sort((a, b) => a.name.localeCompare(b.name)),
      sources: clean(sources),
      statuses: [...LEAD_STATUSES],
      projects: projects.map((p: any) => ({ id: String(p._id), name: p.projectName })),
      propertyTypes: clean([...ptA, ...ptB]),
      stages: [...OPP_STAGES],
      canFilterEmployee: !own,
    };
  }

  /* ================================================================ */
  /* Main dashboard payload                                            */
  /* ================================================================ */
  async getDashboard(q: DashboardFilterDto, user: AuthUser) {
    const tzRaw = Number(q.tz);
    const tz = Number.isFinite(tzRaw) && q.tz !== undefined && q.tz !== '' ? tzRaw : 330;
    const today = dayOf(new Date(), tz);
    const [from, to] = resolveRange(q.preset || 'year', q.from, q.to, today);
    const [pf, pt] = prevRange(from, to);
    const own = this.isOwnScope(user.role);
    const empSel = own ? String(user.id) : q.employee || '';

    /* ---------- load raw data ---------- */
    const leadQuery: any = own ? { assignedTo: user.id } : {};
    const oppQuery: any = own ? { assignedTo: user.id } : {};
    const actQuery: any = own ? { performedBy: user.id } : empSel ? { performedBy: empSel } : {};

    let projectDoc: any = null;
    if (q.project) {
      try {
        projectDoc = await this.projectModel.findById(q.project).select('projectName').lean().exec();
      } catch {
        projectDoc = null;
      }
    }
    const projRx = projectDoc?.projectName ? new RegExp(escapeRegex(projectDoc.projectName), 'i') : null;

    const [users, leadDocs, oppDocs, propDocs, projDocs, actDocs, empDocs, holDocs] = await Promise.all([
      this.userModel.find({ isActive: true }).select('firstName lastName email').lean().exec(),
      this.leadModel
        .find(leadQuery)
        .select(
          'contactId source status outcome temperature assignedTo createdAt scheduleDate scheduleTime followupNote nextRemark requirement interestedIn folder keywords siteVisits.visitStatus',
        )
        .populate('contactId', 'firstName lastName')
        .lean()
        .exec(),
      this.oppModel
        .find(oppQuery)
        .select(
          'contactId status assignedTo createdAt estRevenue maxBudget budgetUnit schedulePurpose scheduleRemark folder keyword description lookingFor',
        )
        .populate('contactId', 'firstName lastName')
        .lean()
        .exec(),
      this.propertyModel
        .find()
        .select('name status type propertyType location city locality builder price createdAt')
        .lean()
        .exec(),
      this.projectModel.find().select('projectName status city price createdAt').lean().exec(),
      this.activityModel
        .find(actQuery)
        .sort({ timestamp: -1 })
        .limit(30)
        .populate('performedBy', 'firstName lastName')
        .lean()
        .exec(),
      this.employeeModel
        .find()
        .select('firstName lastName dob joiningDate designation department')
        .lean()
        .exec(),
      this.holidayModel.find({ status: { $ne: 'Inactive' } }).lean().exec(),
    ]);

    const uname = new Map<string, string>(users.map((u: any) => [String(u._id), this.fullName(u)]));
    const ename = (id: string | null) => (id ? uname.get(id) || 'Unknown' : 'Unassigned');
    const cname = (c: any) => (c ? `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Customer' : 'Customer');

    /* ---------- normalise opportunities ---------- */
    const oppsRaw: O[] = (oppDocs as any[]).map((o) => {
      const rupee = Number(o.estRevenue) > 0 ? Number(o.estRevenue) : toRupees(o.maxBudget, o.budgetUnit);
      return {
        id: String(o._id),
        lead: cname(o.contactId),
        emp: o.assignedTo ? String(o.assignedTo) : null,
        stage: classifyOppStage(o),
        status: o.status === 'In Progress' ? 'Open' : o.status,
        value: rupee,
        created: dayOf(o.createdAt, tz),
        contactId: o.contactId?._id ? String(o.contactId._id) : null,
        text: `${o.folder || ''} ${o.keyword || ''} ${o.description || ''} ${o.lookingFor || ''}`,
      };
    });
    const wonByContact = new Map<string, number>();
    oppsRaw
      .filter((o) => o.status === 'Won' && o.contactId)
      .forEach((o) => wonByContact.set(o.contactId!, (wonByContact.get(o.contactId!) || 0) + o.value));

    /* ---------- normalise leads ---------- */
    const leadsRaw: L[] = (leadDocs as any[]).map((l) => {
      const status = classifyLeadStatus(l);
      const visits: any[] = l.siteVisits || [];
      const cid = l.contactId?._id ? String(l.contactId._id) : null;
      return {
        id: String(l._id),
        name: cname(l.contactId),
        source: String(l.source || 'Other').trim() || 'Other',
        status,
        emp: l.assignedTo ? String(l.assignedTo) : null,
        created: dayOf(l.createdAt, tz),
        contactId: cid,
        value: status === 'Converted' && cid ? wonByContact.get(cid) || 0 : 0,
        hasVisit: visits.length > 0,
        visitDone: visits.some((v) => /complet|done|visited|attended/i.test(v?.visitStatus || '')),
        schedDate: parseScheduleDate(l.scheduleDate),
        schedTime: normTime(l.scheduleTime),
        closed: l.status === 'Won' || l.status === 'Lost',
        note: l.followupNote || '',
        next: l.nextRemark || '',
        text: `${l.interestedIn || ''} ${l.folder || ''} ${l.keywords || ''} ${l.requirement || ''}`,
      };
    });

    /* ---------- apply the Edit-Dashboard filters ---------- */
    const base = (l: L) =>
      (!empSel || l.emp === empSel) &&
      (!q.source || l.source === q.source) &&
      (!projRx || projRx.test(l.text));
    const all = leadsRaw.filter(base);
    const ns = all.filter((l) => inR(l.created, from, to));
    const leads = q.status ? ns.filter((l) => l.status === q.status) : ns;
    const prevLeads = all.filter((l) => inR(l.created, pf, pt) && (!q.status || l.status === q.status));

    const fuBase = all.filter((l) => !q.status || l.status === q.status).filter((l) => l.schedDate !== null);
    const fu = fuBase.filter((l) => inR(l.schedDate, from, to));

    const oppOk = (o: O) =>
      (!empSel || o.emp === empSel) && (!projRx || projRx.test(o.text)) && (!q.stage || o.stage === q.stage);
    const oppsAll = oppsRaw.filter(oppOk);
    const opps = oppsAll.filter((o) => inR(o.created, from, to));
    const prevOpps = oppsAll.filter((o) => inR(o.created, pf, pt));

    const propText = (p: any) => `${p.name || ''} ${p.builder || ''}`;
    const propType = (p: any) => String(p.propertyType || p.type || '').trim();
    const propOk = (p: any) =>
      (!projRx || projRx.test(propText(p))) && (!q.propertyType || propType(p) === q.propertyType);
    const propsAll = (propDocs as any[]).filter(propOk);
    const dayP = (p: any) => dayOf(p.createdAt, tz);
    const props = propsAll.filter((p) => inR(dayP(p), from, to));
    const prevProps = propsAll.filter((p) => inR(dayP(p), pf, pt));

    const projsAll = (projDocs as any[]).filter((p) => !q.project || String(p._id) === q.project);
    const projs = projsAll.filter((p) => inR(dayP(p), from, to));
    const prevProjs = projsAll.filter((p) => inR(dayP(p), pf, pt));

    /* ---------- helpers ---------- */
    const sum = <T>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0);
    const spark = (days: number[], a: number, b: number) => {
      const n = Math.min(24, Math.max(2, b - a + 1));
      const step = (b - a + 1) / n;
      const bk = Array(n).fill(0);
      days.forEach((d) => {
        if (d < a || d > b) return;
        bk[Math.min(n - 1, Math.floor((d - a) / step))]++;
      });
      return bk;
    };
    const conv = (a: L[]) => a.filter((l) => l.status === 'Converted');
    const contacted = (l: L) => !['New', 'Positive – Not Connected'].includes(l.status);
    const reached = (l: L, stage: string) => {
      const si = pipeIndex(stage);
      if (pipeIndex(l.status) >= si) return true;
      if (l.hasVisit && si <= pipeIndex('Site Visit Scheduled')) return true;
      if (l.visitDone && si <= pipeIndex('Site Visit Completed')) return true;
      return false;
    };
    const interested = (l: L) => reached(l, 'Interested');

    /* follow-ups (one per lead, from schedule date/time) */
    const fuCategory = (l: L) =>
      l.closed ? 'completed' : (l.schedDate as number) < today ? 'overdue' : l.schedDate === today ? 'today' : 'upcoming';
    const fuRows = fu
      .map((l) => ({
        id: l.id,
        lead: l.name,
        empId: l.emp,
        emp: ename(l.emp),
        date: dayToIso(l.schedDate as number),
        time: l.schedTime,
        category: fuCategory(l),
        status: l.closed ? 'Completed' : (l.schedDate as number) < today ? 'Overdue' : 'Pending',
        last: l.note || '—',
        next: l.next || '—',
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const fuCounts = {
      today: fuRows.filter((r) => r.category === 'today').length,
      upcoming: fuRows.filter((r) => r.category === 'upcoming').length,
      overdue: fuRows.filter((r) => r.category === 'overdue').length,
      completed: fuRows.filter((r) => r.category === 'completed').length,
      pending: fuRows.filter((r) => r.category !== 'completed').length,
    };

    /* ---------- KPI cards ---------- */
    const wk = weekStart(today);
    const newLeadsIn = (a: number, b: number) =>
      all.filter((l) => inR(l.created, a, b) && (!q.status || l.status === q.status)).length;
    const lpWin = (a: number, b: number) => {
      const [x, y] = prevRange(a, b);
      return { count: newLeadsIn(a, b), prev: newLeadsIn(x, y) };
    };
    const mo = firstOfMonth(today);
    const kpis = {
      leads: {
        total: leads.length,
        prev: prevLeads.length,
        assigned: leads.filter((l) => l.emp).length,
        unassigned: leads.filter((l) => !l.emp).length,
        spark: spark(leads.map((l) => l.created), from, to),
      },
      newLeads: {
        today: lpWin(today, today),
        yesterday: lpWin(today - 1, today - 1),
        week: lpWin(wk, today),
        month: lpWin(mo, today),
      },
      opportunities: {
        total: opps.length,
        prev: prevOpps.length,
        open: opps.filter((o) => o.status === 'Open').length,
        lost: opps.filter((o) => o.status === 'Lost').length,
        spark: spark(opps.map((o) => o.created), from, to),
      },
      properties: {
        total: props.length,
        prev: prevProps.length,
        available: props.filter((p) => p.status === 'Available').length,
        sold: props.filter((p) => p.status === 'Sold Out').length,
        spark: spark(props.map(dayP), from, to),
      },
      projects: {
        total: projs.length,
        prev: prevProjs.length,
        available: projs.filter((p) => p.status === 'Available').length,
        soldOut: projs.filter((p) => p.status === 'Sold Out').length,
        spark: spark(projs.map(dayP), from, to),
      },
      employees: own ? null : { total: users.length },
      revenue: {
        value: sum(conv(leads), (l) => l.value),
        prev: sum(conv(prevLeads), (l) => l.value),
        wonDeals: conv(leads).length,
        spark: spark(conv(leads).map((l) => l.created), from, to),
      },
    };

    /* ---------- lead status cards ---------- */
    const leadStatus = [
      { key: 'leads', label: 'Total leads', count: ns.length, percent: 100 },
      { key: 'followups', label: 'Total follow-ups', count: fu.length, percent: null },
      ...LEAD_STATUSES.filter((s) => s !== 'New').map((s) => {
        const c = ns.filter((l) => l.status === s).length;
        return { key: s, label: s, count: c, percent: pct(c, ns.length) };
      }),
      ...(own ? [] : [{ key: 'unassigned', label: 'Unassigned', count: ns.filter((l) => !l.emp).length, percent: pct(ns.filter((l) => !l.emp).length, ns.length) }]),
    ];
    // "New" status card sits after Total follow-ups, like the other cards
    const newC = ns.filter((l) => l.status === 'New').length;
    leadStatus.splice(2, 0, { key: 'New', label: 'New', count: newC, percent: pct(newC, ns.length) });

    /* ---------- funnel ---------- */
    const f: [string, number][] = [
      ['Total leads', ns.length],
      ['Assigned leads', ns.filter((l) => l.emp).length],
      ['Contacted leads', ns.filter(contacted).length],
      ['Interested', ns.filter((l) => reached(l, 'Interested')).length],
      ['Site visit required', ns.filter((l) => reached(l, 'Site Visit Required')).length],
      ['Site visit scheduled', ns.filter((l) => reached(l, 'Site Visit Scheduled')).length],
      ['Site visit completed', ns.filter((l) => reached(l, 'Site Visit Completed')).length],
      ['Converted', ns.filter((l) => l.status === 'Converted').length],
    ];
    const funnel = f.map(([label, count], i) => {
      const prev = i ? f[i - 1][1] : count;
      const ofPrev = i ? pct(count, prev) : 100;
      return {
        label,
        count,
        ofTotal: pct(count, f[0][1]),
        ofPrev,
        drop: i ? Math.max(0, Math.round((100 - ofPrev) * 10) / 10) : 0,
      };
    });

    /* ---------- sources ---------- */
    const srcNames = [...new Set(ns.map((l) => l.source))];
    const sourceRows = srcNames
      .map((s) => {
        const ls = ns.filter((l) => l.source === s);
        const ids = new Set(ls.map((l) => l.id));
        const cv = conv(ls);
        return {
          source: s,
          leads: ls.length,
          interested: ls.filter(interested).length,
          followups: fu.filter((x) => ids.has(x.id)).length,
          visits: ls.filter((l) => l.visitDone || l.status === 'Site Visit Scheduled').length,
          converted: cv.length,
          rate: pct(cv.length, ls.length),
          value: sum(cv, (l) => l.value),
        };
      })
      .sort((a, b) => b.leads - a.leads);

    /* ---------- employees: leaderboard + comparison ---------- */
    const empIdsWithLeads = new Set(leadsRaw.map((l) => l.emp).filter(Boolean) as string[]);
    const empList = users
      .map((u: any) => String(u._id))
      .filter((id) => empIdsWithLeads.has(id) && (!empSel || id === empSel));
    const leaderboard = empList.map((id) => {
      const ls = ns.filter((l) => l.emp === id);
      const mine = fu.filter((x) => x.emp === id);
      const done = mine.filter((x) => x.closed).length;
      const cv = conv(ls);
      const value = sum(cv, (l) => l.value);
      return {
        id,
        name: ename(id),
        assigned: ls.length,
        contacted: ls.filter(contacted).length,
        fuRate: pct(done, mine.length),
        interested: ls.filter(interested).length,
        visits: ls.filter((l) => l.visitDone).length,
        converted: cv.length,
        rate: pct(cv.length, ls.length),
        value,
        avg: cv.length ? Math.round(value / cv.length) : 0,
        overdue: mine.filter((x) => !x.closed && (x.schedDate as number) < today).length,
      };
    });

    const months = [5, 4, 3, 2, 1, 0].map((b) => monthStart(today, b));
    const comparison = {
      months: months.map(monthLabel),
      series: empList.map((id) => ({
        name: ename(id).split(' ')[0],
        data: months.map(
          (m) => leadsRaw.filter((l) => l.emp === id && l.status === 'Converted' && monthKey(l.created) === monthKey(m)).length,
        ),
      })),
    };

    /* ---------- single-employee panel ---------- */
    let employeePanel: any = null;
    if (empSel && uname.has(empSel)) {
      const ct = (a: number, b: number) => all.filter((l) => inR(l.created, a, b)).length;
      const cv = conv(ns);
      const cnt = (s: string) => ns.filter((l) => l.status === s).length;
      employeePanel = {
        id: empSel,
        name: ename(empSel),
        items: [
          ['Total assigned leads', all.length],
          ['New leads (range)', ns.length],
          ["Today's leads", ct(today, today)],
          ["Yesterday's leads", ct(today - 1, today - 1)],
          ["This week's leads", ct(wk, today)],
          ["This month's leads", ct(mo, today)],
          ['Total follow-ups', fu.length],
          ['Pending follow-ups', fuCounts.pending],
          ['Completed follow-ups', fuCounts.completed],
          ['Positive', cnt('Positive')],
          ['Negative', cnt('Negative')],
          ['Interested', cnt('Interested')],
          ['Not interested', cnt('Not Interested')],
          ['Not connected', cnt('Positive – Not Connected')],
          ['Callback requested', cnt('Callback Requested')],
          ['DND', cnt('DND')],
          ['Site visit required', cnt('Site Visit Required')],
          ['Site visit scheduled', cnt('Site Visit Scheduled')],
          ['Site visit completed', cnt('Site Visit Completed')],
          ['Converted', cv.length],
        ].map(([label, value]) => ({ label, value, type: 'num' })).concat([
          { label: 'Conversion rate', value: pct(cv.length, ns.length) as any, type: 'pct' },
          { label: 'Total deal value', value: sum(cv, (l) => l.value) as any, type: 'money' },
        ]),
      };
    }

    /* ---------- opportunities ---------- */
    const won = opps.filter((o) => o.status === 'Won');
    const openO = opps.filter((o) => o.status === 'Open');
    const opportunities = {
      total: opps.length,
      open: openO.length,
      won: won.length,
      lost: opps.filter((o) => o.status === 'Lost').length,
      pipelineValue: sum(openO, (o) => o.value),
      closedValue: sum(won, (o) => o.value),
      avgDeal: won.length ? sum(won, (o) => o.value) / won.length : 0,
      winRate: pct(won.length, opps.length),
      stages: OPP_STAGES.map((s) => ({ label: s, count: opps.filter((o) => o.stage === s).length })),
    };

    /* ---------- properties ---------- */
    const group = (arr: any[], key: (x: any) => string) => {
      const m = new Map<string, number>();
      arr.forEach((x) => {
        const k = key(x) || 'Not set';
        m.set(k, (m.get(k) || 0) + 1);
      });
      return [...m.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
    };
    const properties = {
      total: props.length,
      totalValue: sum(props, (p) => parseMoney(p.price)),
      status: group(props, (p) => String(p.status || '')),
      types: group(props, propType).slice(0, 8),
      locations: group(props, (p) => String(p.locality || p.location || p.city || '').trim()).slice(0, 8),
    };

    /* ---------- projects ---------- */
    const projRows = projsAll.map((p: any) => {
      const rx = new RegExp(escapeRegex(p.projectName || '§'), 'i');
      const ps = (propDocs as any[]).filter((x) => rx.test(propText(x)));
      const sold = ps.filter((x) => x.status === 'Sold Out');
      return {
        name: p.projectName,
        status: p.status || '—',
        city: p.city || '',
        properties: ps.length,
        available: ps.filter((x) => x.status === 'Available').length,
        sales: sold.length,
        revenue: sum(sold, (x) => parseMoney(x.price)),
      };
    });
    const projects = {
      total: projsAll.length,
      status: group(projsAll, (p) => String(p.status || '')),
      rows: projRows,
    };

    /* ---------- activities ---------- */
    const activities = (actDocs as any[]).map((a) => ({
      when: a.timestamp,
      emp: a.performedBy ? this.fullName(a.performedBy) : 'System',
      type: String(a.type || 'system'),
      text: a.description,
    }));

    /* ---------- birthdays, anniversaries, holidays ---------- */
    const occ: any[] = [];
    (empDocs as any[]).forEach((e) => {
      const nm = `${e.firstName || ''} ${e.lastName || ''}`.trim();
      const add = (type: string, src: any) => {
        if (!src) return;
        const n = nextAnniversary(src, today, tz);
        occ.push({
          name: nm, type, date: dayToIso(n.day), days: n.day - today, years: n.years,
          designation: e.designation || '', department: e.department || '', company: false,
        });
      };
      add('Birthday', e.dob);
      if (e.joiningDate && nextAnniversary(e.joiningDate, today, tz).years >= 1) add('Work anniversary', e.joiningDate);
    });
    (holDocs as any[]).forEach((h) => {
      const src = parseScheduleDate(h.date);
      if (src === null) return;
      const n = nextAnniversary(new Date(src * 86400000), today, 0);
      occ.push({
        name: h.name, type: h.type || 'Holiday', date: dayToIso(n.day), days: n.day - today, years: null,
        designation: '', department: '', company: true,
      });
    });
    occ.sort((a, b) => a.days - b.days || a.type.localeCompare(b.type));

    return {
      meta: {
        range: { from: dayToIso(from), to: dayToIso(to), prevFrom: dayToIso(pf), prevTo: dayToIso(pt) },
        today: dayToIso(today),
        scope: own ? 'own' : 'all',
        permissions: { employeeFilter: !own, orgKpis: !own, unassigned: !own, compare: !own },
        generatedAt: new Date().toISOString(),
      },
      filterLabels: {
        employee: empSel ? ename(empSel) : '',
        project: projectDoc?.projectName || '',
      },
      filters: {
        preset: q.preset || 'year', from: q.from || '', to: q.to || '', employee: empSel,
        source: q.source || '', status: q.status || '', project: q.project || '',
        propertyType: q.propertyType || '', stage: q.stage || '',
      },
      kpis,
      leadStatus,
      employeePanel,
      funnel,
      sources: { pie: sourceRows.map((r) => ({ label: r.source, value: r.leads })), rows: sourceRows },
      leaderboard,
      comparison,
      followUps: { counts: fuCounts, rows: fuRows.slice(0, 300) },
      opportunities,
      properties,
      projects,
      activities,
      occasions: occ.filter((o) => o.days <= 366).slice(0, 80),
    };
  }
}
