// The user's accounts, behind one interface. Tonight there is only SampleAccounts, which holds
// built-in demo data and says so in every view. The real provider will read mail and calendar
// through the browser connection (PLAN.md section 4) and implement the same interface.
import type { CalEvent, Draft, Message, Source } from "../../schema/index.ts";
import { addDays, at, iso, weekStart } from "../time.ts";

export interface Accounts {
  readonly source: Source;
  readonly me: string;
  mail(): Promise<Message[]>;
  events(from: Date, to: Date): Promise<CalEvent[]>;
  send(d: Draft): Promise<void>;
  createEvent(e: CalEvent): Promise<void>;
  removeEvent(id: string): Promise<void>;
}

export class SampleAccounts implements Accounts {
  readonly source: Source = { label: "sample mailbox and calendar", sample: true };
  readonly me = "Bob";
  sent: Draft[] = [];
  private inbox: Message[];
  private cal: CalEvent[];

  constructor(now: Date) {
    const today = (h: number, m = 0) => iso(at(now, h, m));
    const next = weekStart(addDays(now, 7));
    const nx = (d: number, h: number, m = 0) => iso(at(addDays(next, d), h, m));
    this.inbox = [
      { id: "m1", from: "Dana Okafor", fromAddress: "dana@okafor.studio", subject: "Call next week?", at: today(8, 12), unread: true,
        body: "Hi Bob, could we find 30 minutes next week to go over the Q1 plan? Any afternoon works for me except Friday." },
      { id: "m2", from: "Mom", fromAddress: "mom@family.example", subject: "Sunday lunch", at: today(7, 40), unread: true,
        body: "Are you coming on Sunday? Dad is making the curry. Let me know by Friday so I can shop." },
      { id: "m3", from: "Kuroneko Delivery", fromAddress: "noreply@kuroneko.example", subject: "Your parcel arrives today", at: today(6, 5), unread: true,
        body: "Your parcel is out for delivery and should arrive between 14:00 and 16:00." },
      { id: "m4", from: "The Weekly Fold", fromAddress: "newsletter@weeklyfold.example", subject: "Issue 212", at: today(5, 0), unread: true,
        body: "This week: paper engineering, a new stapler, and reader mail." },
    ];
    this.cal = [
      { id: "e0", title: "1:1 with Priya", start: today(15), end: today(15, 30) },
      { id: "e1", title: "Standup", start: nx(0, 10), end: nx(0, 10, 30) },
      { id: "e2", title: "Budget review", start: nx(0, 13), end: nx(0, 15) },
      { id: "e3", title: "Design review", start: nx(1, 13), end: nx(1, 14) },
      { id: "e4", title: "Lunch with Kenji", start: nx(2, 12), end: nx(2, 13, 30) },
      { id: "e5", title: "Workshop", start: nx(3, 14), end: nx(3, 16) },
      { id: "e6", title: "Offsite", start: nx(4, 9), end: nx(4, 17) },
    ];
  }
  async mail() { return this.inbox; }
  async events(from: Date, to: Date) { const a = iso(from), b = iso(to); return this.cal.filter((e) => e.end > a && e.start < b); }
  async send(d: Draft) { this.sent.push(d); }
  async createEvent(e: CalEvent) { this.cal.push({ ...e, ghost: undefined }); }
  async removeEvent(id: string) { this.cal = this.cal.filter((e) => e.id !== id); }
}
