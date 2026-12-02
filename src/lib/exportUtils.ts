import type { Employer, Transaction } from '../types/database';
import { formatDDMMYYYY } from './dateMelbourne';

function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  // Mitigate CSV formula injection in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Exports filtered transactions to a tax-ready CSV with DD/MM/YYYY dates.
 */
export function exportTransactionsToCSV(
  transactions: Transaction[],
  employersMap: Map<string, Employer>,
  filename = 'shiftledger-income.csv'
) {
  const headers = [
    'Date (DD/MM/YYYY)',
    'Type',
    'Employer',
    'Hours Worked',
    'Shift Start',
    'Shift End',
    'Amount (AUD)',
    'Notes',
  ];

  const rows = transactions.map((tx) => {
    const employerName = tx.employer_id
      ? employersMap.get(tx.employer_id)?.name ?? 'Unknown Employer'
      : 'No Employer';
    return [
      formatDDMMYYYY(tx.transaction_date),
      tx.type,
      employerName,
      tx.hours_worked ?? '',
      tx.shift_start ? tx.shift_start.slice(0, 5) : '',
      tx.shift_end ? tx.shift_end.slice(0, 5) : '',
      tx.amount.toFixed(2),
      tx.notes ?? '',
    ]
      .map(sanitizeCsvCell)
      .join(',');
  });

  const csv = [headers.join(','), ...rows].join('\r\n');
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;');
}

/**
 * Exports entries as an iCalendar (.ics) file importable into Google/Apple Calendar.
 */
export function exportTransactionsToICS(
  transactions: Transaction[],
  employersMap: Map<string, Employer>,
  filename = 'shiftledger-shifts.ics'
) {
  const escapeIcsText = (text: string) =>
    text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ShiftLedger//Melbourne Income Tracker//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:ShiftLedger Income',
    'X-WR-TIMEZONE:Australia/Melbourne',
  ];

  for (const tx of transactions) {
    const employerName = tx.employer_id
      ? employersMap.get(tx.employer_id)?.name ?? 'Shift'
      : 'Income';
    const compactDate = tx.transaction_date.replace(/-/g, '');
    const summary = `${employerName} — $${tx.amount.toFixed(2)} AUD`;
    const descParts = [
      `Amount: $${tx.amount.toFixed(2)} AUD`,
      tx.hours_worked != null ? `Hours: ${tx.hours_worked}` : null,
      tx.notes ? `Notes: ${tx.notes}` : null,
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${tx.id}@shiftledger.local`);
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`);

    if (tx.shift_start && tx.shift_end) {
      const startTime = tx.shift_start.replace(/:/g, '').slice(0, 4) + '00';
      const endTime = tx.shift_end.replace(/:/g, '').slice(0, 4) + '00';
      // Handle overnight shift end date
      let endDateCompact = compactDate;
      if (tx.shift_end <= tx.shift_start) {
        const d = new Date(`${tx.transaction_date}T12:00:00`);
        d.setDate(d.getDate() + 1);
        endDateCompact = d.toISOString().slice(0, 10).replace(/-/g, '');
      }
      lines.push(`DTSTART;TZID=Australia/Melbourne:${compactDate}T${startTime}`);
      lines.push(`DTEND;TZID=Australia/Melbourne:${endDateCompact}T${endTime}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  triggerDownload(lines.join('\r\n'), filename, 'text/calendar;charset=utf-8;');
}
