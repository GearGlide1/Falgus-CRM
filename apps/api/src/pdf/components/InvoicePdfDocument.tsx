import { Document, Image, Page, Text, View } from '@react-pdf/renderer';
import { money } from '../../../../../packages/shared/src/index.js';
import { splitScriptRuns } from '../data.js';
import { FONT_DEVANAGARI, FONT_LATIN } from '../fonts.js';
import type { PdfInvoiceData } from '../types.js';
import { PDF_COLORS, styles } from '../styles.js';
import { BiText } from './BiText.js';

function statusBadgeColors(inv: PdfInvoiceData): { bg: string; fg: string } {
  if (inv.voided) return { bg: PDF_COLORS.rejectedBg, fg: PDF_COLORS.rejectedFg };
  if (inv.paymentStatus === 'Paid') return { bg: PDF_COLORS.paidBg, fg: PDF_COLORS.paidFg };
  if (inv.paymentStatus === 'Partially Paid') {
    return { bg: PDF_COLORS.partialBg, fg: PDF_COLORS.partialFg };
  }
  if (inv.status === 'Picked up' && inv.balance > 0) {
    return { bg: PDF_COLORS.dueBg, fg: PDF_COLORS.dueFg };
  }
  return { bg: PDF_COLORS.approvedBg, fg: PDF_COLORS.approvedFg };
}

function InvoiceHeader({ inv }: { inv: PdfInvoiceData }) {
  return (
    <View style={styles.headRow} wrap={false}>
      <View>
        <BiText style={styles.eyebrow}>INVOICE / चालान</BiText>
        <Text style={styles.invoiceNumber}>{inv.invoiceNumber}</Text>
      </View>
      <View style={styles.dateCol}>
        <BiText style={styles.label}>DATE / तारीख</BiText>
        <Text style={styles.val}>{inv.invoiceDate}</Text>
      </View>
    </View>
  );
}

function CompanySection({ inv }: { inv: PdfInvoiceData }) {
  const b = inv.business;
  const companyMeta = [
    b.gstin ? `GSTIN: ${b.gstin}` : '',
    b.pan ? `PAN: ${b.pan}` : '',
    b.phone || '',
    b.email || '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.section} wrap={false}>
      <View style={styles.companyRow}>
        {b.logoSrc ? <Image src={b.logoSrc} style={styles.logo} /> : null}
        <View style={styles.companyCopy}>
          <BiText style={styles.companyName}>{b.legalName}</BiText>
          {b.address ? <BiText style={styles.companyAddress}>{b.address}</BiText> : null}
          {companyMeta ? <BiText style={styles.companyMeta}>{companyMeta}</BiText> : null}
        </View>
      </View>
    </View>
  );
}

function PartiesSection({ inv }: { inv: PdfInvoiceData }) {
  const badge = statusBadgeColors(inv);
  const pickupLine =
    `Pickup: ${inv.orderDate}` +
    (inv.loadedKg ? ` · Loaded / लदा वजन: ${inv.loadedKg.toLocaleString('en-IN')} kg` : '');

  return (
    <View style={styles.section} wrap={false}>
      <View style={styles.gridRow}>
        <View style={styles.gridCol}>
          <BiText style={styles.label}>FARMER / किसान</BiText>
          <BiText style={styles.val}>{inv.farmerName}</BiText>
          {inv.farmerLocation ? <BiText style={styles.muted}>{inv.farmerLocation}</BiText> : null}
        </View>
        <View style={styles.gridCol}>
          <BiText style={styles.label}>ORDER / ऑर्डर</BiText>
          <Text style={styles.val}>{inv.orderNumber}</Text>
          <BiText style={styles.muted}>{pickupLine}</BiText>
          <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
            <BiText style={[styles.statusBadgeText, { color: badge.fg }]}>
              {inv.statusLabel}
            </BiText>
          </View>
        </View>
      </View>
    </View>
  );
}

function LineItemsTable({ inv }: { inv: PdfInvoiceData }) {
  const showHsn = inv.items.some((item) => Boolean(item.hsnSac));
  const showDiscount = inv.items.some((item) => (item.discount ?? 0) > 0);

  return (
    <View style={styles.section}>
      <View style={styles.table}>
        <View style={styles.tableHeader} fixed>
          <View style={styles.colDesc}>
            <BiText style={styles.tableHeaderCell}>DESCRIPTION / विवरण</BiText>
          </View>
          {showHsn ? (
            <View style={styles.colHsn}>
              <Text style={styles.tableHeaderCell}>HSN/SAC</Text>
            </View>
          ) : null}
          <View style={styles.colQty}>
            <BiText style={[styles.tableHeaderCell, styles.numCell]}>QTY / मात्रा</BiText>
          </View>
          <View style={styles.colRate}>
            <BiText style={[styles.tableHeaderCell, styles.numCell]}>RATE / दर</BiText>
          </View>
          {showDiscount ? (
            <View style={styles.colDiscount}>
              <BiText style={[styles.tableHeaderCell, styles.numCell]}>DISC / छूट</BiText>
            </View>
          ) : null}
          <View style={styles.colAmount}>
            <BiText style={[styles.tableHeaderCell, styles.numCell]}>AMOUNT / राशि</BiText>
          </View>
        </View>

        {inv.items.map((item, idx) => (
          <View key={idx} style={styles.tableRow} wrap={false}>
            <View style={styles.colDesc}>
              <BiText style={styles.tableCell}>{item.description}</BiText>
              {item.sublabel ? <BiText style={styles.tableCellSub}>{item.sublabel}</BiText> : null}
            </View>
            {showHsn ? (
              <View style={styles.colHsn}>
                <Text style={styles.tableCell}>{item.hsnSac || '—'}</Text>
              </View>
            ) : null}
            <View style={styles.colQty}>
              <Text style={[styles.tableCell, styles.numCell]}>
                {`${item.quantity.toLocaleString('en-IN')} ${item.unit}`}
              </Text>
            </View>
            <View style={styles.colRate}>
              <Text style={[styles.tableCell, styles.numCell]}>{money(item.rate)}</Text>
            </View>
            {showDiscount ? (
              <View style={styles.colDiscount}>
                <Text style={[styles.tableCell, styles.numCell]}>
                  {item.discount ? money(item.discount) : '—'}
                </Text>
              </View>
            ) : null}
            <View style={styles.colAmount}>
              <Text style={[styles.tableCell, styles.numCell]}>{money(item.amount)}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function SummarySection({ inv }: { inv: PdfInvoiceData }) {
  return (
    <View style={[styles.section, styles.summaryWrap]} wrap={false}>
      <View style={styles.summaryBox}>
        <View style={styles.sumRow}>
          <BiText style={styles.sumLabel}>Subtotal / उप-कुल</BiText>
          <Text style={styles.sumValue}>{money(inv.subtotal)}</Text>
        </View>
        {inv.discountTotal > 0 ? (
          <View style={styles.sumRow}>
            <BiText style={styles.sumLabel}>Discount / छूट</BiText>
            <Text style={styles.sumValue}>{`-${money(inv.discountTotal)}`}</Text>
          </View>
        ) : null}
        <View style={styles.sumRow}>
          <BiText style={styles.sumLabel}>{`GST / जीएसटी (${inv.gstPercent}%)`}</BiText>
          <Text style={styles.sumValue}>{money(inv.taxAmount)}</Text>
        </View>
        <View style={styles.sumTotalRow}>
          <BiText style={styles.sumTotalText}>Total / कुल</BiText>
          <Text style={styles.sumTotalText}>{money(inv.total)}</Text>
        </View>
        <View style={styles.sumRow}>
          <BiText style={styles.sumLabel}>Received / प्राप्त</BiText>
          <Text style={styles.sumValue}>{money(inv.received)}</Text>
        </View>
        {inv.voided ? (
          <View style={[styles.callout, { backgroundColor: PDF_COLORS.rejectedBg }]}>
            <BiText style={[styles.calloutText, { color: PDF_COLORS.rejectedFg }]}>
              REJECTED — nothing due / अस्वीकृत
            </BiText>
          </View>
        ) : inv.paidInFull ? (
          <View style={[styles.callout, { backgroundColor: PDF_COLORS.paidBg }]}>
            <BiText style={[styles.calloutText, { color: PDF_COLORS.paidFg }]}>
              PAID IN FULL / भुगतान पूर्ण
            </BiText>
          </View>
        ) : null}
        <View style={styles.sumBalanceRow}>
          <BiText style={styles.sumBalanceText}>Balance due / बकाया</BiText>
          <Text style={styles.sumBalanceText}>{money(inv.balance)}</Text>
        </View>
      </View>
    </View>
  );
}

function PaymentHistoryTable({ inv }: { inv: PdfInvoiceData }) {
  if (inv.payments.length === 0) return null;

  return (
    <View style={styles.section}>
      <BiText style={styles.subheading}>PAYMENT HISTORY / भुगतान इतिहास</BiText>
      <View style={styles.table}>
        <View style={styles.tableHeader} fixed>
          <View style={styles.colPayDate}>
            <Text style={styles.tableHeaderCell}>Date</Text>
          </View>
          <View style={styles.colPayMode}>
            <Text style={styles.tableHeaderCell}>Mode</Text>
          </View>
          <View style={styles.colPayRef}>
            <Text style={styles.tableHeaderCell}>Reference</Text>
          </View>
          <View style={styles.colPayAmount}>
            <Text style={[styles.tableHeaderCell, styles.numCell]}>Amount</Text>
          </View>
        </View>

        {inv.payments.map((p) => (
          <View key={p.id} style={styles.tableRow} wrap={false}>
            <View style={styles.colPayDate}>
              <Text style={styles.tableCell}>{p.date}</Text>
            </View>
            <View style={styles.colPayMode}>
              <BiText style={styles.tableCell}>
                {p.reverses ? `${p.mode} (Reversal / वापसी)` : p.mode}
              </BiText>
            </View>
            <View style={styles.colPayRef}>
              <BiText style={styles.tableCell}>{p.reference || '—'}</BiText>
            </View>
            <View style={styles.colPayAmount}>
              <Text style={[styles.tableCell, styles.numCell]}>{money(p.amount)}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function NotesSection({ inv }: { inv: PdfInvoiceData }) {
  const b = inv.business;
  const bankLine = [b.bank, b.upi ? `UPI: ${b.upi}` : ''].filter(Boolean).join(' · ');
  if (!bankLine && !b.paymentNote && !inv.revisedAt) return null;

  return (
    <View style={styles.sectionLast} wrap={false}>
      {bankLine ? (
        <Text style={styles.noteText}>
          <Text style={styles.noteStrong}>{'Bank & UPI: '}</Text>
          <BiText style={styles.noteText}>{bankLine}</BiText>
        </Text>
      ) : null}
      {b.paymentNote ? <BiText style={styles.noteText}>{b.paymentNote}</BiText> : null}
      {inv.revisedAt ? (
        <BiText style={styles.noteMuted}>{`Revised / संशोधित: ${inv.revisedAt}`}</BiText>
      ) : null}
    </View>
  );
}

export interface InvoicePdfDocumentProps {
  invoices: PdfInvoiceData[];
}

export function InvoicePdfDocument({ invoices }: InvoicePdfDocumentProps) {
  const isBulk = invoices.length > 1;
  const title =
    invoices.length === 1
      ? `Invoice ${invoices[0].invoiceNumber}`
      : `Sales Invoices (${invoices.length})`;

  return (
    <Document
      title={title}
      author={invoices[0]?.business.legalName || 'Falgus CRM'}
      creator="Falgus CRM"
      producer="Falgus CRM (@react-pdf/renderer)"
    >
      {invoices.map((inv) => (
        <Page key={`${inv.invoiceNumber}-${inv.orderNumber}`} size="A4" style={styles.page}>
          <InvoiceHeader inv={inv} />
          <CompanySection inv={inv} />
          <PartiesSection inv={inv} />
          <LineItemsTable inv={inv} />
          <SummarySection inv={inv} />
          <PaymentHistoryTable inv={inv} />
          <NotesSection inv={inv} />
          <View style={styles.pageFooter} fixed>
            <Text style={[styles.pageFooterText, { flex: 1, paddingRight: 12 }]}>
              {splitScriptRuns(`${inv.invoiceNumber} · ${inv.business.legalName}`).map(
                (run, idx) => (
                  <Text
                    key={idx}
                    style={{
                      fontFamily:
                        run.script === 'devanagari' ? FONT_DEVANAGARI : FONT_LATIN,
                    }}
                  >
                    {run.text}
                  </Text>
                ),
              )}
            </Text>
            <Text
              fixed
              style={styles.pageFooterNum}
              render={({ pageNumber, totalPages, subPageNumber, subPageTotalPages }) =>
                isBulk
                  ? `Page ${subPageNumber} of ${subPageTotalPages} (${pageNumber}/${totalPages})`
                  : `Page ${pageNumber} of ${totalPages}`
              }
            />
          </View>
        </Page>
      ))}
    </Document>
  );
}
