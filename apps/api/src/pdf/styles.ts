import { StyleSheet } from '@react-pdf/renderer';
import { FONT_LATIN } from './fonts.js';

// Palette matches apps/web/src/index.css Light Style 1 invoice tokens
export const PDF_COLORS = {
  text: '#202224',
  secondary: '#5a5e66',
  border: '#e4e7ed',
  borderStrong: '#d5d8e0',
  surfaceMuted: '#f5f6fa',
  accent: '#3262d7',
  paidBg: '#e0f5f0',
  paidFg: '#006b58',
  rejectedBg: '#fde9e9',
  rejectedFg: '#b42318',
  dueBg: '#fff0e6',
  dueFg: '#9f3e0c',
  partialBg: '#f1ecff',
  partialFg: '#5b21b6',
  approvedBg: '#e8efff',
  approvedFg: '#2149ad',
};

export const styles = StyleSheet.create({
  page: {
    fontFamily: FONT_LATIN,
    fontSize: 10,
    color: PDF_COLORS.text,
    backgroundColor: '#ffffff',
    paddingTop: 38,
    paddingHorizontal: 40,
    paddingBottom: 56,
  },

  // Sections
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 2,
    borderBottomColor: PDF_COLORS.accent,
  },
  section: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: PDF_COLORS.border,
  },
  sectionLast: {
    paddingTop: 12,
    paddingBottom: 4,
  },

  // Header
  eyebrow: {
    fontSize: 8.5,
    fontWeight: 700,
    letterSpacing: 0.5,
    color: PDF_COLORS.secondary,
  },
  invoiceNumber: {
    fontSize: 20,
    fontWeight: 800,
    color: PDF_COLORS.text,
    marginTop: 2,
    lineHeight: 1.2,
  },
  dateCol: {
    alignItems: 'flex-end',
  },
  label: {
    fontSize: 8,
    fontWeight: 700,
    letterSpacing: 0.35,
    color: PDF_COLORS.secondary,
    textTransform: 'uppercase',
  },
  val: {
    fontSize: 11,
    fontWeight: 700,
    color: PDF_COLORS.text,
    marginTop: 1,
  },
  muted: {
    fontSize: 8.5,
    color: PDF_COLORS.secondary,
    marginTop: 2,
  },

  // Company
  companyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  logo: {
    width: 44,
    height: 44,
    objectFit: 'contain',
    borderRadius: 4,
  },
  companyCopy: {
    flex: 1,
  },
  companyName: {
    fontSize: 13.5,
    fontWeight: 700,
    color: PDF_COLORS.text,
    marginBottom: 2,
  },
  companyAddress: {
    fontSize: 9.5,
    color: PDF_COLORS.secondary,
    marginBottom: 2,
  },
  companyMeta: {
    fontSize: 8.5,
    color: PDF_COLORS.secondary,
  },

  // Farmer & Order grid
  gridRow: {
    flexDirection: 'row',
    gap: 16,
  },
  gridCol: {
    flex: 1,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingVertical: 2.5,
    paddingHorizontal: 7,
    borderRadius: 4,
  },
  statusBadgeText: {
    fontSize: 8,
    fontWeight: 700,
  },

  // Tables
  subheading: {
    fontSize: 8.5,
    fontWeight: 700,
    color: PDF_COLORS.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  table: {
    width: '100%',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: PDF_COLORS.surfaceMuted,
    borderTopWidth: 1,
    borderTopColor: PDF_COLORS.border,
    borderBottomWidth: 1,
    borderBottomColor: PDF_COLORS.border,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  tableHeaderCell: {
    fontSize: 8,
    fontWeight: 700,
    color: PDF_COLORS.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: PDF_COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'flex-start',
  },
  tableCell: {
    fontSize: 9.5,
    color: PDF_COLORS.text,
  },
  tableCellSub: {
    fontSize: 8,
    color: PDF_COLORS.secondary,
    marginTop: 1,
  },
  numCell: {
    textAlign: 'right',
  },

  // Line items column widths
  colDesc: { flex: 1, paddingRight: 8 },
  colHsn: { width: 64, paddingRight: 6 },
  colQty: { width: 72, paddingRight: 6 },
  colRate: { width: 74, paddingRight: 6 },
  colDiscount: { width: 66, paddingRight: 6 },
  colAmount: { width: 88 },

  // Payment history column widths
  colPayDate: { width: 78, paddingRight: 6 },
  colPayMode: { width: 120, paddingRight: 6 },
  colPayRef: { flex: 1, paddingRight: 8 },
  colPayAmount: { width: 92 },

  // Summary
  summaryWrap: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  summaryBox: {
    width: 240,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 3,
  },
  sumLabel: {
    fontSize: 9.5,
    color: PDF_COLORS.text,
  },
  sumValue: {
    fontSize: 9.5,
    color: PDF_COLORS.text,
    textAlign: 'right',
  },
  sumTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderTopWidth: 1,
    borderTopColor: PDF_COLORS.borderStrong,
    marginTop: 4,
    paddingTop: 6,
    paddingBottom: 3,
  },
  sumTotalText: {
    fontSize: 12.5,
    fontWeight: 800,
    color: PDF_COLORS.text,
  },
  sumBalanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 3,
  },
  sumBalanceText: {
    fontSize: 10.5,
    fontWeight: 700,
    color: PDF_COLORS.text,
  },
  callout: {
    marginVertical: 4,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 3,
    alignSelf: 'flex-start',
  },
  calloutText: {
    fontSize: 8.5,
    fontWeight: 700,
  },

  // Footer notes inside invoice
  noteText: {
    fontSize: 9.5,
    color: PDF_COLORS.text,
    marginBottom: 3,
  },
  noteStrong: {
    fontWeight: 700,
  },
  noteMuted: {
    fontSize: 8.5,
    color: PDF_COLORS.secondary,
    marginTop: 2,
  },

  // Fixed page footer
  pageFooter: {
    position: 'absolute',
    bottom: 20,
    left: 40,
    right: 40,
    height: 24,
    borderTopWidth: 1,
    borderTopColor: PDF_COLORS.border,
    paddingTop: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageFooterText: {
    fontSize: 8,
    color: PDF_COLORS.secondary,
  },
  pageFooterNum: {
    fontSize: 8,
    color: PDF_COLORS.secondary,
    textAlign: 'right',
  },
});
