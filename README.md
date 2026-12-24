# Streamline Automation · Quotations & Invoices

Internal tool for preparing Streamline Automation quotations and invoices.
Live at <https://sp121.github.io/quotation-maker/>

1. Fill in the client and add services. Start typing a description to pick from our service list
   (ERP implementation, app development, AMC, …).
2. The A4 quotation preview updates as you type.
3. Click **Download PDF**.

## Invoices

- Switch the form to **🧾 Invoice** to bill directly, or open a saved quotation and click
  **Create Invoice from this Quotation**: items and client are copied, the quotation number goes
  into *Ref / PO No.* and the quotation is marked *Accepted*.
- Invoices have their own numbering (`SLA-INV-001`), a due date, place of supply (filled from the
  client's GSTIN) and *Amount Received*; the PDF shows **TAX INVOICE** with GST, and
  *Balance Due* after a part payment.
- Status follows the payment: Unpaid → Partially Paid → Paid. Unpaid invoices past their due date
  are flagged **Overdue** in *Saved*.

## Company details

Everything printed in the quotation header (name, logo, email, website, phone, address, GSTIN,
bank details), quotation and invoice number prefixes (`SLA-QT-`, `SLA-INV-`), default terms and the service list live in
**[firm.js](firm.js)**. Edit that file and push to update the tool for everyone.
These are the same on every device; **⚙️ Company** only holds the signature and numbering/terms defaults.

## Features

GST (CGST + SGST / IGST), simple tax or no tax, per-item and overall discount, other charges,
round-off, amount in words (Indian lakh/crore format for ₹), saved quotations, reusable clients
and services, and backup/restore.

Quotations are stored in the browser of the device that made them (localStorage). Use
**Saved → Backup all data** to keep a copy or move them to another device.

Fonts: Inter, Playfair Display, Noto Sans (SIL Open Font License). PDF: jsPDF + jsPDF-AutoTable.

© Streamline Automation · <https://streamlineautomation.in/>
