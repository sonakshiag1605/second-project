import { jsPDF } from 'jspdf';
import type { BudgetPlan, EventRecord, Sponsorship, User } from '../types';
import { calculateBudgetSummary, getLineVarianceStatus } from './budgetMath';

export function downloadCertificatePdf(student: User, event: EventRecord, ticketCode: string) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  // Outer border
  doc.setDrawColor(79, 70, 229);
  doc.setLineWidth(2);
  doc.rect(12, 12, 273, 186);
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.6);
  doc.rect(16, 16, 265, 178);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(79, 70, 229);
  doc.text('GLA UNIVERSITY • EVENT HIVE', 148.5, 34, { align: 'center' });

  doc.setFontSize(30);
  doc.setTextColor(15, 23, 42);
  doc.text('CERTIFICATE OF PARTICIPATION', 148.5, 56, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(71, 85, 105);
  doc.text('This is proudly presented to', 148.5, 76, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(79, 70, 229);
  doc.text(student.name, 148.5, 94, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Roll Number: ${student.roll_number || 'GLA-STUDENT'}   •   ${student.course_year || 'GLA University'}`,
    148.5,
    106,
    { align: 'center' }
  );

  doc.setFontSize(13);
  doc.text('for actively participating and completing verified check-in at', 148.5, 122, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(event.title, 148.5, 136, { align: 'center' });

  const dateStr = new Date(event.start_time).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`Organized by ${event.club}  •  Venue: ${event.venue}  •  Date: ${dateStr}`, 148.5, 148, {
    align: 'center',
  });

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Ticket ID: ${ticketCode}`, 30, 178);
  doc.text('Faculty Coordinator, GLA University', 265, 178, { align: 'right' });

  doc.save(`Certificate-${event.slug}-${student.roll_number || 'GLA'}.pdf`);
}

export function downloadBudgetPdf(budget: BudgetPlan, eventTitle: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const activeSponsor =
    budget.expected_sponsorship > 0
      ? budget.expected_sponsorship
      : budget.confirmed_sponsorship || 0;
  const summary = calculateBudgetSummary({
    items: budget.items,
    gstEnabled: budget.gst_enabled,
    contingencyPct: budget.contingency_pct,
    expectedAttendees: budget.expected_attendees,
    ticketPrice: budget.ticket_price,
    sponsorshipAmount: activeSponsor,
    scenario: budget.scenario || 'expected',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(79, 70, 229);
  doc.text('Event Hive — Hive Budget Plan', 16, 20);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(eventTitle, 16, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const scenLabel =
    budget.scenario === 'pessimistic' ? 'Pessimistic (60%)' : budget.scenario === 'optimistic' ? 'Optimistic (100%)' : 'Expected (80%)';
  doc.text(
    `Type: ${budget.event_type}  |  Capacity: ${budget.expected_attendees}  |  Ticket: INR ${budget.ticket_price}  |  Scenario: ${scenLabel}  |  GST: ${
      budget.gst_enabled ? '18%' : 'Off'
    }  |  Contingency: ${budget.contingency_pct}%`,
    16,
    36
  );

  let y = 48;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Category', 16, y);
  doc.text('Description', 65, y);
  doc.text('Planned (INR)', 142, y, { align: 'right' });
  doc.text('Actual (INR)', 170, y, { align: 'right' });
  doc.text('Variance', 194, y, { align: 'right' });
  y += 3;
  doc.line(16, y, 194, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  for (const it of budget.items) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    const planned = it.quantity * it.unit_cost;
    const v = getLineVarianceStatus(planned, it.actual_cost);
    doc.text(it.category.slice(0, 24), 16, y);
    doc.text(it.description.slice(0, 38), 65, y);
    doc.text(planned.toLocaleString('en-IN'), 142, y, { align: 'right' });
    doc.text(it.actual_cost.toLocaleString('en-IN'), 170, y, { align: 'right' });
    doc.text(`${v.variance >= 0 ? '+' : ''}${v.variance.toLocaleString('en-IN')}`, 194, y, { align: 'right' });
    y += 6.5;
  }

  y += 4;
  doc.line(16, y, 194, y);
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.text(`Subtotal: INR ${summary.subtotal.toLocaleString('en-IN')}`, 16, y);
  doc.text(`Total Cost (incl. GST & Buffer): INR ${summary.totalCost.toLocaleString('en-IN')}`, 95, y);
  y += 6;
  doc.text(
    `Expected Revenue: INR ${summary.expectedRevenue.toLocaleString('en-IN')} (Tickets INR ${summary.ticketRevenue.toLocaleString('en-IN')} + Sponsorship INR ${summary.sponsorshipUsed.toLocaleString('en-IN')})`,
    16,
    y
  );
  y += 6;
  doc.text(`Net Result: INR ${summary.netProfitLoss.toLocaleString('en-IN')}`, 16, y);
  doc.text(`Break-Even Ticket: INR ${summary.breakEvenTicketPrice}`, 95, y);
  y += 6;
  doc.text(`Sponsorship Gap: INR ${summary.sponsorshipGap.toLocaleString('en-IN')}`, 16, y);

  doc.save(`Budget-Plan-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

export function downloadSponsorshipProposalPdf(params: {
  eventTitle: string;
  club: string;
  venue: string;
  expectedFootfall: number;
  packages: { tier: string; price: number; benefits: string }[];
}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('SPONSORSHIP PROPOSAL', 18, 18);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.eventTitle}  •  ${params.club}  •  GLA University`, 18, 28);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text(
    `Expected Student Footfall: ${params.expectedFootfall}+   |   Venue: ${params.venue}`,
    18,
    50
  );

  let y = 64;
  for (const pkg of params.packages) {
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(18, y, 174, 28, 3, 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(79, 70, 229);
    doc.text(`${pkg.tier} Tier — INR ${pkg.price.toLocaleString('en-IN')}`, 24, y + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(doc.splitTextToSize(pkg.benefits, 162), 24, y + 18);
    y += 34;
  }

  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Generated via Event Hive • GLA University Campus Event Management', 18, 280);
  doc.save(`Sponsorship-Proposal-${params.eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

export function downloadSponsorRoiPdf(eventTitle: string, sponsorships: Sponsorship[], registrations: number, attended: number) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(79, 70, 229);
  doc.text('Sponsor ROI & Impact Report', 16, 20);
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(eventTitle, 16, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(
    `Total Registrations: ${registrations}   |   Verified Check-ins: ${attended}   |   Est. Campus Impressions: ${Math.max(
      1200,
      registrations * 8
    ).toLocaleString('en-IN')}`,
    16,
    38
  );

  let y = 52;
  doc.setFont('helvetica', 'bold');
  doc.text('Sponsor', 16, y);
  doc.text('Tier', 88, y);
  doc.text('Type', 118, y);
  doc.text('Status', 148, y);
  doc.text('Amount (INR)', 194, y, { align: 'right' });
  y += 3;
  doc.line(16, y, 194, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  for (const s of sponsorships) {
    doc.text((s.sponsor_name || 'Sponsor').slice(0, 32), 16, y);
    doc.text(s.sponsor_tier || '-', 88, y);
    doc.text(s.type, 118, y);
    doc.text(s.status, 148, y);
    doc.text(s.amount.toLocaleString('en-IN'), 194, y, { align: 'right' });
    y += 7;
  }

  doc.save(`Sponsor-ROI-${eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}

export function downloadPostEventReportPdf(params: {
  event: EventRecord;
  aiSummary: string;
  aiMode: string;
}) {
  const { event, aiSummary, aiMode } = params;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  doc.setFillColor(79, 70, 229);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text(`Post-Event Report: ${event.title}`, 16, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.text(
    `${event.club}  •  ${event.venue}  •  ${event.start_time ? new Date(event.start_time).toLocaleDateString('en-IN') : 'TBD'}`,
    16,
    25
  );

  let y = 44;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Executive Summary (${aiMode})`, 16, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const summaryLines = doc.splitTextToSize(aiSummary, 178);
  doc.text(summaryLines, 16, y);
  y += summaryLines.length * 5 + 6;

  // Metrics grid
  const revenue = event.confirmed_count * event.fee;
  const sponsorTotal = (event.sponsorships || [])
    .filter((s) => s.status === 'Confirmed' || s.status === 'Received')
    .reduce((a, b) => a + b.amount, 0);
  const expenseTotal = (event.expenses || []).reduce((a, b) => a + b.amount, 0);
  const attRate = event.confirmed_count > 0 ? Math.round((event.checked_in_count / event.confirmed_count) * 100) : 0;
  const avgRating =
    event.feedback && event.feedback.length > 0
      ? (event.feedback.reduce((a, b) => a + b.rating, 0) / event.feedback.length).toFixed(1)
      : 'N/A';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Attendance & Financial Snapshot', 16, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Confirmed: ${event.confirmed_count}  |  Waitlisted: ${event.waitlisted_count}  |  Checked-in: ${event.checked_in_count} (${attRate}%)  |  Avg Rating: ${avgRating}/5`,
    16,
    y
  );
  y += 6;
  doc.text(
    `Ticket Revenue: INR ${revenue.toLocaleString('en-IN')}  |  Sponsorships: INR ${sponsorTotal.toLocaleString(
      'en-IN'
    )}  |  Expenses: INR ${expenseTotal.toLocaleString('en-IN')}  |  Net: INR ${(
      revenue +
      sponsorTotal -
      expenseTotal
    ).toLocaleString('en-IN')}`,
    16,
    y
  );
  y += 10;

  if (event.budget && event.budget.items.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Planned vs Actual Budget Variance', 16, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const it of event.budget.items) {
      if (y > 265) {
        doc.addPage();
        y = 20;
      }
      const planned = it.quantity * it.unit_cost;
      const diff = it.actual_cost - planned;
      doc.text(
        `${it.category}: Planned INR ${planned.toLocaleString('en-IN')} | Actual INR ${it.actual_cost.toLocaleString(
          'en-IN'
        )} | Variance ${diff >= 0 ? '+' : ''}INR ${diff.toLocaleString('en-IN')}`,
        16,
        y
      );
      y += 5.5;
    }
    y += 5;
  }

  if (event.winners && event.winners.length > 0) {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Winners & Special Honours', 16, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const w of event.winners) {
      doc.text(`${w.position.toUpperCase()}: ${w.team_or_person_name} — ${w.project_or_title} (${w.prize})`, 16, y);
      y += 5.5;
    }
    y += 5;
  }

  if (event.feedback && event.feedback.length > 0) {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Student Feedback Highlights', 16, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const fb of event.feedback.slice(0, 4)) {
      const lines = doc.splitTextToSize(`(${fb.rating}/5) ${fb.user_name}: "${fb.comment}"`, 178);
      doc.text(lines, 16, y);
      y += lines.length * 4.8 + 2;
    }
  }

  doc.save(`Post-Event-Report-${event.slug}.pdf`);
}
