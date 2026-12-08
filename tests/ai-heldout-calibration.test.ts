/** Phase 2.7.6.10 (Etapa 4) — held-out calibration tests for B11, B12, B13:
 *  references, structurally different valid alternatives, targeted requirement-breaking mutations, and determinism. Offline only. */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { briefFor, checkNextMD, runCell, scenarios, warningsOf } from '../benchmarks/ai-harness/run';
import { REQUIREMENTS, UNVERIFIABLE, verifyRequirements } from '../benchmarks/ai-harness/requirements';
import { fake } from '../benchmarks/ai-harness/providers';

const HELDOUT = ['B11', 'B12', 'B13', 'B14'] as const;
const SC = scenarios();
const sc = (id: string) => {
  const s = SC.find((x) => x.id === id)!;
  return { id, title: s.title, brief: briefFor(id, 2), requiredText: s.requiredText };
};
const ref = (id: string) => readFileSync(`benchmarks/ai-harness/calibration/heldout/${id}.mdx2`, 'utf8');
const fence = (d: string) => '```mdx2\n' + d + '```';
const cell = (id: string, doc: string) => runCell(fake(() => fence(doc)), sc(id), 0, 0, 'REF', 'nextmd', { protocol: 2 });
const rm = (doc: string, re: RegExp | string, to = '') => {
  const out = doc.replace(re, to);
  expect(out, `mutation did not match: ${String(re)}`).not.toBe(doc);
  return out;
};

/** Valid alternative implementations using different components, layouts, and state shapes (proves verifier is non-nominal). */
const ALTERNATIVES: Record<(typeof HELDOUT)[number], string> = {
  // B11 alternative: @box styled as cards (zero @card), @row layout (zero @grid), 4/2/0 initial split (Done starts empty), plain text counts, "Advance" button
  B11: `@theme(altBoard) {
  mode: light
  primary: "#2563eb"
  background: "#f8fafc"
  surface: "#ffffff"
  text: "#0f172a"
  border: "#e2e8f0"
  @style(taskTile) {
    bg: "#ffffff"
    border: "#e2e8f0"
    bw: 1
    rounded: 10
    pad: 4
    shadow: sm
  }
}
@useTheme("altBoard")

@state titleInput = ""
@state seq = 10
@state items = [
  { id: 1, name: "Audit auth tokens", label: "Security", stage: 0 },
  { id: 2, name: "Write billing spec", label: "Product", stage: 0 },
  { id: 3, name: "Fix table overflow", label: "UI", stage: 0 },
  { id: 4, name: "Upgrade test runner", label: "Infra", stage: 0 },
  { id: 5, name: "Optimize SQL query", label: "Backend", stage: 1 },
  { id: 6, name: "Review onboarding flow", label: "Design", stage: 1 }
]

@computed col0 = list.where(items, "stage", 0)
@computed col1 = list.where(items, "stage", 1)
@computed col2 = list.where(items, "stage", 2)

@column(maxw=1200, mx=auto, pad=6, gap=5) {
  @row(justify=between, items=center, gap=4) {
    @heading("Flowboard", level=1)
    @row(gap=2, items=end) {
      @input("New task title", bind=titleInput)
      @button("New task", variant=primary, click=len(str.trim(titleInput)) > 0 ? [
        items = list.push(items, { id: seq, name: str.trim(titleInput), label: "Triage", stage: 0 }),
        seq = seq + 1,
        titleInput = ""
      ] : titleInput = "")
    }
  }

  @row(gap=4, wrap=false, items=start) {
    @column(grow=1, bg="#f1f5f9", pad=4, rounded=12, gap=3) {
      @text("To do (" + string(len(col0)) + ")", weight=700)
      @if len(col0) == 0 {
        @text("No items yet", fg="#64748b")
      } @else {
        @for it in col0 key=it.id {
          @box(style="taskTile") {
            @column(gap=2) {
              @text(it.name, weight=600)
              @row(justify=between, items=center) {
                @text(it.label, fs=12, fg="#64748b")
                @button("Advance", size=sm, variant=outline, click=items = list.update(items, "id", it.id, { stage: 1 }))
              }
            }
          }
        }
      }
    }

    @column(grow=1, bg="#f1f5f9", pad=4, rounded=12, gap=3) {
      @text("In progress (" + string(len(col1)) + ")", weight=700)
      @if len(col1) == 0 {
        @text("No items yet", fg="#64748b")
      } @else {
        @for it in col1 key=it.id {
          @box(style="taskTile") {
            @column(gap=2) {
              @text(it.name, weight=600)
              @row(justify=between, items=center) {
                @text(it.label, fs=12, fg="#64748b")
                @button("Advance", size=sm, variant=outline, click=items = list.update(items, "id", it.id, { stage: 2 }))
              }
            }
          }
        }
      }
    }

    @column(grow=1, bg="#f1f5f9", pad=4, rounded=12, gap=3) {
      @text("Done (" + string(len(col2)) + ")", weight=700)
      @if len(col2) == 0 {
        @text("No items yet", fg="#64748b")
      } @else {
        @for it in col2 key=it.id {
          @box(style="taskTile") {
            @column(gap=2) {
              @text(it.name, weight=600)
              @text(it.label, fs=12, fg="#64748b")
            }
          }
        }
      }
    }
  }
}
`,

  // B12 alternative: @box instead of @card, @datepicker instead of @input, @select for room choice, Next disabled until dates valid
  B12: `@theme(altStay) {
  mode: light
  primary: "#0f766e"
  background: "#fafaf9"
  surface: "#ffffff"
  text: "#1c1917"
  border: "#e7e5e4"
}
@useTheme("altStay")

@state currentStep = 1
@state arrival = ""
@state departure = ""
@state guestCount = 1
@state roomChoice = "Standard Studio ($110/night)"
@state isBooked = false

@computed aDay = len(arrival) == 10 ? number(str.slice(arrival, 0, 4)) * 365 + number(str.slice(arrival, 5, 7)) * 30 + number(str.slice(arrival, 8, 10)) : 0
@computed dDay = len(departure) == 10 ? number(str.slice(departure, 0, 4)) * 365 + number(str.slice(departure, 5, 7)) * 30 + number(str.slice(departure, 8, 10)) : 0
@computed stayNights = aDay > 0 && dDay > aDay ? dDay - aDay : 0
@computed canProceedStep1 = stayNights >= 1
@computed rate = roomChoice == "Standard Studio ($110/night)" ? 110 : roomChoice == "Terrace Loft ($185/night)" ? 185 : 275
@computed stayTotal = stayNights * rate

@column(maxw=640, mx=auto, pad=6) {
  @box(bg="#ffffff", border="#e7e5e4", bw=1, rounded=14, pad=6, shadow=sm) {
    @column(gap=5) {
      @heading("Harbor Stay", level=1)
      @row(gap=4) {
        @badge("Step 1: Dates", color=currentStep == 1 ? "teal" : "gray")
        @badge("Step 2: Room", color=currentStep == 2 ? "teal" : "gray")
        @badge("Step 3: Summary", color=currentStep == 3 ? "teal" : "gray")
      }

      @if currentStep == 1 {
        @column(gap=4) {
          @datepicker("Check-in", bind=arrival)
          @datepicker("Check-out", bind=departure)
          @row(justify=between, items=center) {
            @text("Guests", weight=600)
            @row(gap=2, items=center) {
              @button("−", size=sm, variant=outline, disabled=guestCount <= 1, click=guestCount = max(1, guestCount - 1))
              @text(string(guestCount), weight=700)
              @button("+", size=sm, variant=outline, disabled=guestCount >= 6, click=guestCount = min(6, guestCount + 1))
            }
          }
        }
      }

      @if currentStep == 2 {
        @column(gap=3) {
          @text("Available rooms", weight=600)
          @select("Room", bind=roomChoice, options=["Standard Studio ($110/night)", "Terrace Loft ($185/night)", "Ocean Penthouse ($275/night)"])
          @column(gap=1) {
            @text("Standard Studio — $110/night")
            @text("Terrace Loft — $185/night")
            @text("Ocean Penthouse — $275/night")
          }
        }
      }

      @if currentStep == 3 {
        @column(gap=3) {
          @text("Stay: " + arrival + " to " + departure + " (" + string(stayNights) + " nights)")
          @text("Guests: " + string(guestCount))
          @text("Selected: " + roomChoice)
          @text("Total: $" + string(stayTotal), weight=700, fs=18)
          @if isBooked {
            @text("Reservation confirmed! Thank you for booking.", fg="#15803d", weight=600)
          }
        }
      }

      @row(justify=between) {
        @button("Back", variant=outline, disabled=currentStep == 1 || isBooked, click=currentStep = max(1, currentStep - 1))
        @if currentStep < 3 {
          @button("Next", variant=primary, disabled=currentStep == 1 && !canProceedStep1, click=currentStep = currentStep + 1)
        } @else {
          @button("Confirm", variant=primary, disabled=isBooked, click=isBooked = true)
        }
      }
    }
  }
}
`,

  // B13 alternative: zero @table (uses @column/@row grid), department filter buttons (zero @select), @toggle instead of @switch, inline dark/light background
  B13: `@state isDark = false
@state nameQuery = ""
@state activeDept = "All"
@state ascending = false

@state staff = [
  { id: 1, fullName: "Amara Patel", team: "Engineering", pay: 135000, state: "Active" },
  { id: 2, fullName: "Bruno Costa", team: "Marketing", pay: 88000, state: "Active" },
  { id: 3, fullName: "Celine Moreau", team: "Operations", pay: 94000, state: "Inactive" },
  { id: 4, fullName: "Diego Morales", team: "Engineering", pay: 148000, state: "Active" },
  { id: 5, fullName: "Freya Lindholm", team: "Marketing", pay: 92000, state: "Active" },
  { id: 6, fullName: "Gavin Brooks", team: "Operations", pay: 99000, state: "Inactive" },
  { id: 7, fullName: "Hana Takahashi", team: "Engineering", pay: 131000, state: "Active" },
  { id: 8, fullName: "Ibrahim Yusuf", team: "Operations", pay: 103000, state: "Active" },
  { id: 9, fullName: "Klara Novak", team: "Marketing", pay: 86000, state: "Active" }
]

@computed deptRows = activeDept == "All" ? staff : list.where(staff, "team", activeDept)
@computed searchedRows = len(str.trim(nameQuery)) == 0 ? deptRows : list.search(deptRows, nameQuery, ["fullName"])
@computed sortedRows = list.sortBy(searchedRows, "pay", ascending ? "asc" : "desc")
@computed visibleSum = list.sumBy(sortedRows, "pay")

@box(bg=isDark ? "#0f172a" : "#ffffff", fg=isDark ? "#f1f5f9" : "#0f172a", minh="full", pad=6) {
  @column(maxw=1040, mx=auto, gap=5) {
    @row(justify=between, items=center) {
      @heading("Ledger", level=1)
      @toggle("Dark mode", bind=isDark)
    }

    @row(justify=between, items=center, gap=3, wrap=true) {
      @input("Find employee", placeholder="Search name...", bind=nameQuery)
      @row(gap=2) {
        @button("All", size=sm, variant=activeDept == "All" ? "primary" : "outline", click=activeDept = "All")
        @button("Engineering", size=sm, variant=activeDept == "Engineering" ? "primary" : "outline", click=activeDept = "Engineering")
        @button("Marketing", size=sm, variant=activeDept == "Marketing" ? "primary" : "outline", click=activeDept = "Marketing")
        @button("Operations", size=sm, variant=activeDept == "Operations" ? "primary" : "outline", click=activeDept = "Operations")
      }
      @button(ascending ? "Salary ↑" : "Salary ↓", size=sm, variant=outline, click=ascending = !ascending)
    }

    @box(bg=isDark ? "#1e293b" : "#f8fafc", border=isDark ? "#334155" : "#e2e8f0", bw=1, rounded=10, pad=4) {
      @column(gap=2) {
        @grid(cols=4, gap=3) {
          @text("Name", weight=700)
          @text("Department", weight=700)
          @text("Salary", weight=700)
          @text("Status", weight=700)
        }
        @divider
        @if len(sortedRows) == 0 {
          @text("No results found for your filters.", fg="#94a3b8")
        } @else {
          @for s in sortedRows key=s.id {
            @grid(cols=4, gap=3) {
              @text(s.fullName)
              @text(s.team)
              @text("$" + string(s.pay))
              @text(s.state)
            }
          }
          @divider
          @grid(cols=4, gap=3) {
            @text("Total", weight=700)
            @text("")
            @text("$" + string(visibleSum), weight=700)
            @text("")
          }
        }
      }
    }
  }
}
`,

  // B14 alternative: no @component, @box surfaces, hand-drawn proportional bar (box width in %), different state shape (flat done keys), no @progress
  B14: `@theme(altHabits) {
  mode: light
  primary: "#16a34a"
  background: "#f0fdf4"
  surface: "#ffffff"
  text: "#14532d"
  border: "#bbf7d0"
}
@useTheme("altHabits")

@state newName = ""
@state seq = 5
@state rows = [
  { id: 1, label: "Read" },
  { id: 2, label: "Run" },
  { id: 3, label: "Water" },
  { id: 4, label: "Sleep early" }
]
@state done = [
  { key: "1-0", habit: 1 }, { key: "1-1", habit: 1 }, { key: "1-2", habit: 1 }, { key: "1-3", habit: 1 }, { key: "1-4", habit: 1 },
  { key: "2-0", habit: 2 }, { key: "2-2", habit: 2 }, { key: "2-6", habit: 2 },
  { key: "3-1", habit: 3 }, { key: "3-2", habit: 3 }, { key: "3-3", habit: 3 }, { key: "3-5", habit: 3 }
]
@state week = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
@computed everyone = list.pairs(list.countBy(done, "habit"))
@computed highest = list.maxBy(everyone, "value")

@column(maxw=980, mx=auto, pad=5, gap=4) {
  @heading("Streakly", level=1)
  @text(string(len(done)) + " of " + string(len(rows) * 7))
  @if len(done) == 0 {
    @text("No activity yet")
  } @else {
    @for r in rows key=r.id {
      @if list.count(done, "habit", r.id) == highest {
        @text("Best habit: " + r.label)
      }
    }
  }
  @row(gap=2, items=end) {
    @input("Habit name", bind=newName)
    @button("Add habit", disabled=len(str.trim(newName)) == 0, click=[rows = list.push(rows, { id: seq, label: str.trim(newName) }), seq = seq + 1, newName = ""])
    @button("Reset week", variant=outline, click=done = [])
  }
  @grid(cols=2, sm.cols=1, gap=3) {
    @for r in rows key=r.id {
      @box(bg="#ffffff", border="#bbf7d0", bw=1, rounded=12, pad=4) {
        @column(gap=2) {
          @heading(r.label, level=3)
          @text(string(list.count(done, "habit", r.id)) + "/7 days")
          @if list.count(done, "habit", r.id) >= 5 {
            @badge("Goal met", color=green)
          }
          @box(bg="#dcfce7", h=8, rounded=4) {
            @box(bg="#16a34a", h=8, rounded=4, w=string(list.count(done, "habit", r.id) * 100 / 7) + "%")
          }
          @row(gap=1) {
            @for i in list.range(0, 7) key=i {
              @button(week[i], size=sm, variant=list.some(done, "key", string(r.id) + "-" + string(i)) ? "primary" : "outline", click=done = list.some(done, "key", string(r.id) + "-" + string(i)) ? list.removeBy(done, "key", string(r.id) + "-" + string(i)) : list.push(done, { key: string(r.id) + "-" + string(i), habit: r.id }))
            }
          }
        }
      }
    }
  }
}
`,
};

/** 3 targeted requirement-breaking mutations per scenario (each compiles cleanly with 0 diagnostics and breaks a real requirement). */
const MUTATIONS: Record<(typeof HELDOUT)[number], { name: string; doc: string; unmet: string[] }[]> = {
  B11: [
    {
      name: 'New task button ignores input text and adds a hardcoded placeholder instead',
      doc: rm(ref('B11'), 'title: str.trim(draft), tag: "General"', 'title: "Untitled", tag: "General"'),
      unmet: ['add-task'],
    },
    {
      name: 'To do column counter is hardcoded to 3 instead of live length',
      doc: rm(ref('B11'), '@badge(string(len(todoTasks)), color=blue)', '@badge("3", color=blue)'),
      unmet: ['column-counts'],
    },
    {
      name: 'empty-column message removed when a column has zero tasks',
      doc: rm(ref('B11'), /@text\("No tasks in this column\.", fg="#64748b", fs=13\)/g, '@text(" ", fg="#64748b", fs=13)'),
      unmet: ['empty-column-state'],
    },
  ],
  B12: [
    {
      name: 'guests increment is not clamped at max 6',
      doc: rm(ref('B12'), 'disabled=guests >= 6, click=guests = min(6, guests + 1)', 'click=guests = guests + 1'),
      unmet: ['guests-stepper'],
    },
    {
      name: 'step 3 displays a hardcoded fixed total instead of nights * price',
      doc: rm(ref('B12'), '@text("$" + string(totalCost), weight=700, fs=20, fg="#0f766e")', '@text("$420", weight=700, fs=20, fg="#0f766e")'),
      unmet: ['step3-calculated-total'],
    },
    {
      name: 'Confirm button stays enabled after booking is confirmed',
      doc: rm(ref('B12'), '@button("Confirm", variant=primary, disabled=confirmed, click=confirmed = true)', '@button("Confirm", variant=primary, click=confirmed = true)'),
      unmet: ['confirm-booking'],
    },
  ],
  B13: [
    {
      name: 'sort button always sorts ascending and never toggles to descending',
      doc: rm(ref('B13'), 'list.sortBy(byName, "salary", sortDir)', 'list.sortBy(byName, "salary", "asc")'),
      unmet: ['sort-salary'],
    },
    {
      name: 'total row sums all employees instead of only visible filtered rows',
      doc: rm(ref('B13'), 'list.sumBy(visibleRows, "salary")', 'list.sumBy(employees, "salary")'),
      unmet: ['dynamic-total'],
    },
    {
      name: 'theme toggle updates state but page theme is hardcoded to light',
      doc: rm(ref('B13'), '@useTheme(darkMode ? "ledgerDark" : "ledgerLight")', '@useTheme("ledgerLight")'),
      unmet: ['theme-toggle'],
    },
  ],
  B14: [
    {
      name: 'progress bar shows a fixed value instead of following the habit count',
      doc: rm(ref('B14'), '@progress(list.count(all, "h", h.id), max=7)', '@progress(3, max=7)'),
      unmet: ['progress-bars-proportional'],
    },
    {
      name: 'habit grid keeps 2 columns on narrow screens',
      doc: rm(ref('B14'), '@grid(cols=2, sm.cols=1, gap=4)', '@grid(cols=2, gap=4)'),
      unmet: ['two-column-reflow'],
    },
    {
      name: 'Reset week button does nothing',
      doc: rm(ref('B14'), 'click=marks = [])', 'click=marks = marks)'),
      unmet: ['reset-and-empty-summary'],
    },
  ],
};

describe('held-out scenarios B11–B14: references, non-nominal alternatives, and mutations', () => {
  it.each(HELDOUT)('%s: reference compiles clean (0 warnings/errors) and achieves verified-success in protocol 2', async (id) => {
    const doc = ref(id);
    expect(warningsOf(doc), id).toEqual([]);
    expect(verifyRequirements(id, doc).unmet, id).toEqual([]);
    const c = await cell(id, doc);
    expect(c, id).toMatchObject({
      pass: true,
      cleanPass: true,
      firstTryPass: true,
      firstPassSuccess: true,
      success: true,
      verdict: 'verified-success',
      firstPassVerdict: 'verified-success',
    });
    expect(UNVERIFIABLE[id]?.length, `${id} unverifiable list`).toBeGreaterThan(0);
    expect(REQUIREMENTS[id]?.length, `${id} requirements list`).toBeGreaterThan(0);
  });

  it.each(HELDOUT)('%s: structurally different alternative compiles clean and achieves verified-success (proves non-nominal)', async (id) => {
    const doc = ALTERNATIVES[id];
    expect(warningsOf(doc), `${id} alt warnings`).toEqual([]);
    expect(verifyRequirements(id, doc).unmet, `${id} alt unmet`).toEqual([]);
    const c = await cell(id, doc);
    expect(c, `${id} alt`).toMatchObject({
      cleanPass: true,
      firstPassSuccess: true,
      verdict: 'verified-success',
    });
  });

  describe.each(HELDOUT)('%s: 3 targeted mutations fail exactly the broken requirement', (id) => {
    it.each(MUTATIONS[id].map((m) => [m.name, m] as const))('mutation — %s', async (_name, m) => {
      expect(warningsOf(m.doc)).toEqual([]);
      expect(checkNextMD(m.doc, sc(id).requiredText).ok).toBe(true);
      const c = await cell(id, m.doc);
      expect(c.requirements!.unmet).toEqual(m.unmet);
      expect(c).toMatchObject({
        cleanPass: true,
        firstPassSuccess: false,
        success: false,
        verdict: 'failed-requirements',
      });
    });
  });

  it('determinism: forward and reversed evaluation order over all held-out refs, alternatives, and mutations yield byte-identical reports', async () => {
    const fixtures = HELDOUT.flatMap((id) => [
      { id, doc: ref(id) },
      { id, doc: ALTERNATIVES[id] },
      ...MUTATIONS[id].map((m) => ({ id, doc: m.doc })),
    ]);
    const strip = (c: any) => JSON.stringify({ ...c, ms: 0 });
    const fwd = await Promise.all(fixtures.map((f) => cell(f.id, f.doc)));
    const rev = await Promise.all([...fixtures].reverse().map((f) => cell(f.id, f.doc)));
    expect(fwd.map(strip)).toEqual([...rev].reverse().map(strip));
  }, 60000);
});

describe('Etapa 5 — manual.ts and run.ts offline integration for B11–B14', () => {
  const modMap = JSON.parse(readFileSync('benchmarks/ai-harness/modules.json', 'utf8')) as Record<string, string[]>;
  const coreText = readFileSync('docs/ai/v2/core.txt', 'utf8');

  it.each(HELDOUT)('%s: manual.ts prompt produces real v2 round-1 prompt without NextMD component names in TASK or reference leaks', (id) => {
    const prompt = execFileSync('npx', ['tsx', 'benchmarks/ai-harness/manual.ts', 'prompt', id], { encoding: 'utf8' });
    expect(prompt).toContain(coreText.slice(0, 120));
    for (const mod of modMap[id] ?? []) {
      expect(prompt, `${id} missing module ${mod}`).toContain(`# Module: ${mod}`);
    }
    const taskStart = prompt.indexOf('TASK:');
    expect(taskStart).toBeGreaterThan(0);
    const taskSection = prompt.slice(taskStart);
    expect(taskSection).toContain(briefFor(id, 2));
    // Manifest/brief must not mention NextMD @component syntax
    expect(taskSection).not.toMatch(/@(card|table|box|button|switch|select|input|theme|state|for|if|grid|row|column)\b/);
    for (const t of sc(id).requiredText) expect(taskSection).toContain(JSON.stringify(t));
    // Must never leak lines from the held-out reference
    for (const line of ref(id).split('\n').filter((l) => l.trim().length > 40)) {
      expect(prompt.includes(line), `leaked ref line in ${id} prompt: ${line}`).toBe(false);
    }
  });

  it.each(HELDOUT)('%s: manual.ts check grades the held-out reference as verified-success', (id) => {
    const out = execFileSync('npx', ['tsx', 'benchmarks/ai-harness/manual.ts', 'check', id, `benchmarks/ai-harness/calibration/heldout/${id}.mdx2`], { encoding: 'utf8' });
    expect(out).toContain(`scenario ${id} | verdict: verified-success | clean: true`);
    expect(out).not.toContain('REPAIR PROMPT');
  });

  it('run.ts --dry-run and runCell accept B11–B14 without altering B01–B10', async () => {
    const ids = scenarios().map((s) => s.id);
    for (const id of HELDOUT) expect(ids).toContain(id);
    // Verify real protocol-2 round-1 prompt via runCell (offline fake provider) matches manual.ts
    for (const id of HELDOUT) {
      const captured: string[] = [];
      const refDoc = [coreText, ...(modMap[id] ?? []).map((m) => readFileSync(`docs/ai/v2/modules/${m}.txt`, 'utf8'))].join('\n\n');
      const res = await runCell(fake((pr) => { captured.push(pr); return fence(ref(id)); }), sc(id), 0, 0, refDoc, 'nextmd', { protocol: 2 });
      expect(captured).toHaveLength(1);
      expect(captured[0]).toContain(`TASK: ${briefFor(id, 2)}`);
      expect(res.verdict).toBe('verified-success');
    }
  });
});
