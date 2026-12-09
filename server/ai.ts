import { GoogleGenAI, Type } from '@google/genai';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateEventCopy(input: {
  title: string;
  category: string;
  club: string;
  venue: string;
}): Promise<{
  mode: 'Gemini AI' | 'AI (mock)';
  description: string;
  tagline: string;
  tags: string[];
}> {
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write engaging campus event copy for GLA University.
Event Title: ${input.title}
Category: ${input.category}
Organizing Club: ${input.club}
Venue: ${input.venue}`,
        config: {
          systemInstruction:
            'Return concise, energetic university student-facing copy without jargon.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              tagline: { type: Type.STRING },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.description && parsed.tagline) {
        return {
          mode: 'Gemini AI',
          description: parsed.description,
          tagline: parsed.tagline,
          tags: Array.isArray(parsed.tags) ? parsed.tags : [input.category, input.club],
        };
      }
    } catch {
      // Fallback to clearly labelled mock below
    }
  }

  return {
    mode: 'AI (mock)',
    tagline: `Where campus builders meet at ${input.venue} — presented by ${input.club}.`,
    description: `Join ${input.club} at ${input.venue} for ${input.title}, an immersive ${input.category.toLowerCase()} experience at GLA University. Expect hands-on collaboration, live peer showcases, mentorship from industry practitioners, and verified Hive Points towards your co-curricular record.`,
    tags: [input.category, input.club, 'GLA University', 'Campus Live'],
  };
}

export async function generateSponsorPitch(input: {
  eventTitle: string;
  club: string;
  sponsorName: string;
  tier: string;
  amount: number;
  expectedAttendees: number;
}): Promise<{ mode: 'Gemini AI' | 'AI (mock)'; subject: string; body: string }> {
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Draft a concise corporate sponsorship pitch email for a university event at GLA University.
Event: ${input.eventTitle}
Club: ${input.club}
Sponsor: ${input.sponsorName}
Tier: ${input.tier} (₹${input.amount})
Expected Student Footfall: ${input.expectedAttendees}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              body: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.subject && parsed.body) {
        return { mode: 'Gemini AI', subject: parsed.subject, body: parsed.body };
      }
    } catch {
      // Fallback
    }
  }

  return {
    mode: 'AI (mock)',
    subject: `Sponsorship Partnership: ${input.sponsorName} × ${input.eventTitle} at GLA University`,
    body: `Dear ${input.sponsorName} Partnerships Team,\n\nWe are excited to invite ${input.sponsorName} as our ${input.tier} Partner for "${input.eventTitle}", hosted by ${input.club} at GLA University with ${input.expectedAttendees}+ expected student participants.\n\nFor a ${input.tier} contribution of ₹${input.amount.toLocaleString('en-IN')}, your brand receives stage and backdrop visibility, a dedicated campus engagement booth, digital campaign spotlights across 5,000+ student followers, and direct access to top final-year engineering talent.\n\nWe would love to schedule a brief 15-minute call this week to tailor the deliverables.\n\nWarm regards,\n${input.club} • Event Hive Team\nGLA University, Mathura`,
  };
}

export async function optimizeBudgetAdvice(input: {
  eventTitle: string;
  totalCost: number;
  attendees: number;
  ticketPrice: number;
  sponsorshipAmount: number;
  breakEvenTicketPrice: number;
  sponsorshipGap: number;
  topCategories: { category: string; cost: number }[];
}): Promise<{
  mode: 'Gemini AI' | 'AI (mock)';
  costSavingIdeas: string[];
  recommendedTicketPrice: number;
  recommendedSponsorshipTarget: number;
  summary: string;
}> {
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this university event budget and provide 3 practical cost-saving ideas, a recommended student ticket price (in INR), and a sponsorship target (in INR).
Event: ${input.eventTitle}
Total Cost: ₹${input.totalCost}
Expected Attendees: ${input.attendees}
Current Ticket Price: ₹${input.ticketPrice}
Current Sponsorship: ₹${input.sponsorshipAmount}
Break-even Ticket Price: ₹${input.breakEvenTicketPrice}
Sponsorship Gap: ₹${input.sponsorshipGap}
Top Expense Categories: ${JSON.stringify(input.topCategories)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              costSavingIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedTicketPrice: { type: Type.NUMBER },
              recommendedSponsorshipTarget: { type: Type.NUMBER },
              summary: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (Array.isArray(parsed.costSavingIdeas) && parsed.summary) {
        return {
          mode: 'Gemini AI',
          costSavingIdeas: parsed.costSavingIdeas,
          recommendedTicketPrice: Number(parsed.recommendedTicketPrice) || input.breakEvenTicketPrice,
          recommendedSponsorshipTarget:
            Number(parsed.recommendedSponsorshipTarget) || Math.round(input.totalCost * 0.55),
          summary: parsed.summary,
        };
      }
    } catch {
      // Fallback
    }
  }

  const topCat = input.topCategories[0]?.category || 'Stage, Sound & Lights';
  const recTicket =
    input.ticketPrice === 0 && input.sponsorshipGap > 0
      ? Math.max(49, Math.ceil(input.breakEvenTicketPrice / 10) * 10)
      : Math.max(input.ticketPrice, Math.ceil(input.breakEvenTicketPrice * 1.1));
  const recSponsor = Math.max(input.sponsorshipAmount + input.sponsorshipGap, Math.round(input.totalCost * 0.5));

  return {
    mode: 'AI (mock)',
    recommendedTicketPrice: recTicket,
    recommendedSponsorshipTarget: recSponsor,
    summary: `Your highest spend driver is ${topCat}. Covering 50% of total cost (₹${recSponsor.toLocaleString(
      'en-IN'
    )}) via tiered sponsors keeps student passes affordable at ₹${recTicket}.`,
    costSavingIdeas: [
      `Use GLA University’s in-house AV & seminar hall infrastructure to cut "${topCat}" costs by 20–30%.`,
      'Replace printed paper certificates with QR-verified digital PDF certificates on Event Hive to save ₹40–75 per attendee.',
      'Bundle in-kind food & print sponsorships (refreshment coupons + standee printing) to reduce cash outflow before event day.',
    ],
  };
}

export async function generatePostEventSummary(input: {
  title: string;
  club: string;
  confirmed: number;
  attended: number;
  revenue: number;
  sponsorship: number;
  expenses: number;
  avgRating: number;
}): Promise<{ mode: 'Gemini AI' | 'AI (mock)'; summary: string }> {
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a concise 3-sentence executive summary for a university post-event report:
Event: ${input.title} (${input.club})
Confirmed Registrations: ${input.confirmed}, Checked-In Attendance: ${input.attended}
Ticket Revenue: ₹${input.revenue}, Sponsorship: ₹${input.sponsorship}, Actual Expenses: ₹${input.expenses}
Average Student Feedback: ${input.avgRating}/5`,
      });
      if (response.text && response.text.trim().length > 20) {
        return { mode: 'Gemini AI', summary: response.text.trim() };
      }
    } catch {
      // Fallback
    }
  }

  const attendancePct = input.confirmed > 0 ? Math.round((input.attended / input.confirmed) * 100) : 0;
  const net = input.revenue + input.sponsorship - input.expenses;
  return {
    mode: 'AI (mock)',
    summary: `${input.title}, organized by ${input.club}, recorded ${input.attended} checked-in attendees out of ${input.confirmed} confirmed registrations (${attendancePct}% turnout) with an average student rating of ${input.avgRating.toFixed(
      1
    )}/5. Total inflows of ₹${(input.revenue + input.sponsorship).toLocaleString(
      'en-IN'
    )} against actual expenses of ₹${input.expenses.toLocaleString(
      'en-IN'
    )} resulted in a net ${net >= 0 ? 'surplus' : 'deficit'} of ₹${Math.abs(net).toLocaleString(
      'en-IN'
    )}. Strong sponsor deliverable execution and QR check-in throughput position ${input.club} well for its next flagship edition.`,
  };
}
